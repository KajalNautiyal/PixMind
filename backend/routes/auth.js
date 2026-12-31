const express = require('express');
const rateLimit = require('express-rate-limit');
const { register, verifyOTP, resendOTP, login, getMe, forgotPassword, resetPassword, setVaultPin, verifyVaultPin, checkVaultPinStatus } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { validate, registerSchema, loginSchema, otpSchema, resendOTPSchema, forgotPasswordSchema, resetPasswordSchema, vaultPinSchema } = require('../middleware/validate');

const router = express.Router();

// Rate limiters — prevents brute force attacks
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per window
  message: {
    success: false,
    message: 'Too many attempts. Please try again after 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const otpLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 5, // 5 OTP requests per window
  message: {
    success: false,
    message: 'Too many OTP requests. Please try again after 5 minutes.',
  },
});

const pinLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10, // 10 PIN attempts
  message: { success: false, message: 'Too many PIN attempts. Try again later.' },
});

// Public routes (with rate limiting + validation)
router.post('/register', authLimiter, validate(registerSchema), register);
router.post('/verify-otp', otpLimiter, validate(otpSchema), verifyOTP);
router.post('/resend-otp', otpLimiter, validate(resendOTPSchema), resendOTP);
router.post('/login', authLimiter, validate(loginSchema), login);
router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), resetPassword);

// Protected routes
router.get('/me', protect, getMe);
router.post('/set-vault-pin', protect, pinLimiter, validate(vaultPinSchema), setVaultPin);
router.post('/verify-vault-pin', protect, pinLimiter, validate(vaultPinSchema), verifyVaultPin);
router.get('/vault-pin-status', protect, checkVaultPinStatus);

module.exports = router;
