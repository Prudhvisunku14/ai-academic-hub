const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const list = (v, max = 30) =>
  Array.isArray(v) ? v.map((x) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, max) : undefined;

/** Whitelist profile fields so clients can never set passwordHash, statistics, _id, etc. */
export const pickUserProfile = (body = {}) => {
  const out = {
    username: str(body.username, 30)?.toLowerCase(),
    fullName: str(body.fullName, 100),
    email: str(body.email, 200)?.toLowerCase() || undefined,
    fieldOfStudy: str(body.fieldOfStudy, 100),
    college: str(body.college, 150),
    academicYear: str(body.academicYear, 50),
    interests: list(body.interests),
    favoritePlatforms: list(body.favoritePlatforms),
  };
  if (out.username && !/^[a-z0-9_]{3,30}$/.test(out.username)) {
    throw Object.assign(new Error('Username must be 3-30 characters: letters, numbers, underscore'), { statusCode: 400 });
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && v !== ''));
};
