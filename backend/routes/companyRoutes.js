import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createCompanyHandler,
  deleteCompanyHandler,
  getCompanyByIdHandler,
  listCompaniesHandler,
  updateCompanyHandler,
} from '../controllers/companyController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  companyIdParamSchema,
  createCompanySchema,
  listCompaniesQuerySchema,
  updateCompanySchema,
} from '../validators/companyValidator.js';

export const companyReadRouter = Router();
companyReadRouter.use(authenticate, requirePermission(PERMISSIONS.JOBS_READ));
companyReadRouter.get('/', validateRequest({ query: listCompaniesQuerySchema }), listCompaniesHandler);
companyReadRouter.get('/:id', validateRequest({ params: companyIdParamSchema }), getCompanyByIdHandler);

export const adminCompanyRouter = Router();
adminCompanyRouter.use(authenticate, authorize('admin'), requirePermission(PERMISSIONS.COMPANIES_MANAGE));

adminCompanyRouter.get('/', validateRequest({ query: listCompaniesQuerySchema }), listCompaniesHandler);
adminCompanyRouter.get('/:id', validateRequest({ params: companyIdParamSchema }), getCompanyByIdHandler);
adminCompanyRouter.post('/', validateRequest({ body: createCompanySchema }), createCompanyHandler);
adminCompanyRouter.put(
  '/:id',
  validateRequest({ params: companyIdParamSchema, body: updateCompanySchema }),
  updateCompanyHandler
);
adminCompanyRouter.delete('/:id', validateRequest({ params: companyIdParamSchema }), deleteCompanyHandler);
