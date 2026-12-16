export const GRAVITY = 9.81;

export const DEFAULTS = {
  mass: 1000,
  mu: 0.1,
  radius: 60,
  speedKmh: 27.6,
};

export function calculatePhysics({ mass, mu, radius, speedKmh }) {
  const speedMs = speedKmh / 3.6;
  const maxSpeedMs = Math.sqrt(mu * GRAVITY * radius);
  const maxSpeedKmh = maxSpeedMs * 3.6;
  const requiredForce = (mass * speedMs ** 2) / radius;
  const maxStaticFriction = mu * mass * GRAVITY;
  const centripetalAcceleration = speedMs ** 2 / radius;
  const demandRatio = maxStaticFriction > 0 ? requiredForce / maxStaticFriction : Infinity;

  let status = 'safe';
  if (speedKmh > maxSpeedKmh) status = 'over';
  else if (maxSpeedKmh - speedKmh <= 0.05) status = 'critical';
  else if (demandRatio >= 0.81) status = 'near';

  return {
    speedMs,
    maxSpeedMs,
    maxSpeedKmh,
    requiredForce,
    maxStaticFriction,
    centripetalAcceleration,
    demandRatio,
    excessAcceleration: Math.max(0, centripetalAcceleration - mu * GRAVITY),
    status,
  };
}

export function formatNumber(value, digits = 1) {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('zh-TW', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatForce(value) {
  return formatNumber(value, 0);
}
