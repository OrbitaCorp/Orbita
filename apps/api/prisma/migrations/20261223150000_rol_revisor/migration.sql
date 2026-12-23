-- Rol REVISOR de platform_admins: la cuenta de demostración para quienes revisan
-- la app en App Store y Google Play. Solo suma un valor al enum: no toca datos.
-- La API le niega todo salvo su propia sesión (AuthGuard, @AbiertoAlRevisor).

-- AlterEnum
ALTER TYPE "PlatformAdminRole" ADD VALUE IF NOT EXISTS 'REVISOR';
