import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/index.js';
import { hashPassword } from './password.js';

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || 'tnp.director@university.edu').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';

  if (password.length < 8) {
    console.error('[Seed] SEED_ADMIN_PASSWORD must be at least 8 characters.');
    process.exit(1);
  }

  try {
    await connectDB();
    const passwordHash = await hashPassword(password);

    const existing = await User.findOne({ email });
    if (existing) {
      existing.role = 'admin';
      existing.isActive = true;
      existing.passwordHash = passwordHash;
      await existing.save();
      console.info(`[Seed] Updated admin user: ${email}`);
    } else {
      await User.create({
        email,
        passwordHash,
        role: 'admin',
        isActive: true,
      });
      console.info(`[Seed] Created admin user: ${email}`);
    }
  } finally {
    await disconnectDB();
  }
}

seedAdmin();
