const jwt = require('jsonwebtoken');

/**
 * Issue a short-lived Vault unlock JWT scoped strictly to a user's Privacy Vault session.
 */
const signVaultToken = (userId) =>
  jwt.sign(
    { userId: String(userId), purpose: 'vault' },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );

/**
 * Verify a vault unlock token string and confirm ownership + purpose.
 */
const verifyVaultTokenForUser = (token, expectedUserId) => {
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return (
      decoded &&
      decoded.purpose === 'vault' &&
      String(decoded.userId) === String(expectedUserId)
    );
  } catch {
    return false;
  }
};

/**
 * Express middleware requiring a verified X-Vault-Token header on sensitive vault routes.
 * Uses HTTP 403 (not 401) so missing/expired vault PIN does not force global app logout.
 */
const requireVaultPin = (req, res, next) => {
  const vaultToken = req.headers['x-vault-token'];

  if (!verifyVaultTokenForUser(vaultToken, req.userId)) {
    return res.status(403).json({
      success: false,
      code: 'VAULT_PIN_REQUIRED',
      message: 'Vault PIN verification required or session expired.',
    });
  }

  next();
};

module.exports = { signVaultToken, verifyVaultTokenForUser, requireVaultPin };
