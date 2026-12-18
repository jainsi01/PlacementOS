import mongoose from 'mongoose';
import { AuditLog, MODEL_REGISTRY, syncAllModelIndexes } from '../models/index.js';
import { AppError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

function assertDbConnected() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

async function safeGetCollectionIndexes(Model) {
  try {
    return await Model.collection.listIndexes().toArray();
  } catch (error) {
    // NamespaceNotFound (code 26) occurs before a collection has any inserted docs or synced indexes
    if (error?.code === 26 || error?.codeName === 'NamespaceNotFound') {
      return [];
    }
    throw error;
  }
}

export async function getDatabaseOverview({ page = 1, limit = 20, includeIndexes = false }) {
  assertDbConnected();

  const pagination = parsePagination({ page, limit }, { page: 1, limit: 20, maxLimit: 50 });
  const entries = Object.entries(MODEL_REGISTRY);
  const total = entries.length;
  const pageEntries = entries.slice(pagination.skip, pagination.skip + pagination.limit);

  const [dbStats, models] = await Promise.all([
    mongoose.connection.db.stats(),
    Promise.all(
      pageEntries.map(async ([modelName, Model]) => {
        const [documentCount, indexes] = await Promise.all([
          Model.estimatedDocumentCount(),
          includeIndexes ? safeGetCollectionIndexes(Model) : Promise.resolve(null),
        ]);

        const item = {
          modelName,
          collection: Model.collection.name,
          documentCount,
          definedIndexesCount: Model.schema.indexes().length,
        };

        if (includeIndexes) {
          item.indexes = indexes.map((idx) => ({
            name: idx.name,
            key: idx.key,
            unique: Boolean(idx.unique),
            expireAfterSeconds: idx.expireAfterSeconds,
          }));
        }

        return item;
      })
    ),
  ]);

  return {
    data: {
      databaseName: mongoose.connection.name,
      collectionsCount: dbStats.collections ?? 0,
      totalObjects: dbStats.objects ?? 0,
      dataSizeBytes: dbStats.dataSize ?? 0,
      storageSizeBytes: dbStats.storageSize ?? 0,
      totalModels: total,
      models,
    },
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function getModelSchemaDetails(modelName) {
  assertDbConnected();

  const Model = MODEL_REGISTRY[modelName];
  if (!Model) {
    throw new NotFoundError(`Model '${modelName}' is not registered.`);
  }

  const [documentCount, liveIndexes] = await Promise.all([
    Model.estimatedDocumentCount(),
    safeGetCollectionIndexes(Model),
  ]);

  const fields = [];
  Model.schema.eachPath((pathName, schemaType) => {
    if (pathName === '__v') return;
    fields.push({
      path: pathName,
      instance: schemaType.instance,
      required: Boolean(schemaType.isRequired),
      enumValues: Array.isArray(schemaType.enumValues) && schemaType.enumValues.length ? schemaType.enumValues : undefined,
      hiddenByDefault: schemaType.selected === false ? true : undefined,
    });
  });

  return {
    modelName,
    collection: Model.collection.name,
    documentCount,
    fields,
    definedIndexes: Model.schema.indexes().map(([keys, options]) => ({ keys, options })),
    liveIndexes: liveIndexes.map((idx) => ({
      name: idx.name,
      key: idx.key,
      unique: Boolean(idx.unique),
      expireAfterSeconds: idx.expireAfterSeconds,
    })),
  };
}

export async function syncDatabaseIndexes({ modelName, actorId, actorRole, ipAddress }) {
  assertDbConnected();

  let synced;
  if (modelName) {
    const Model = MODEL_REGISTRY[modelName];
    if (!Model) {
      throw new NotFoundError(`Model '${modelName}' is not registered.`);
    }
    const dropped = await Model.syncIndexes();
    synced = [{ modelName, collection: Model.collection.name, droppedIndexes: dropped }];
  } else {
    synced = await syncAllModelIndexes();
  }

  await AuditLog.create({
    actorId,
    actorRole,
    action: 'DATABASE_INDEXES_SYNCED',
    targetCollection: modelName ? MODEL_REGISTRY[modelName].collection.name : 'all',
    targetId: modelName || 'all',
    metadata: { modelsCount: synced.length },
    ipAddress: ipAddress || '',
  });

  return {
    syncedCount: synced.length,
    results: synced,
  };
}

export async function listAuditLogs({ page = 1, limit = 20, action, targetCollection }) {
  assertDbConnected();

  const pagination = parsePagination({ page, limit }, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};
  if (action) filter.action = action;
  if (targetCollection) filter.targetCollection = targetCollection;

  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    data: items,
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}
