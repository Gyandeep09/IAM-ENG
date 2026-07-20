const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect, authorize } = require('../middleware/authMiddleware');
const passport = require('passport');
const generateToken = require('../utils/generateToken');
const { verifyCaptcha } = require('../middleware/captchaMiddleware');

router.post('/register', verifyCaptcha, authController.registerUser);
router.post('/login', authController.loginUser);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);
router.post('/send-otp', authController.sendOtp);
router.post('/verify-otp', authController.verifyOtp);

router.post('/refresh', authController.refreshToken);
router.post('/logout', protect, authController.logout); 

router.get('/me', protect, authController.getMe);

router.get('/admin-dashboard', protect, authorize('admin'), authController.getAdminData);

router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'], session: false }));

router.get('/google/callback',
    passport.authenticate('google', { session: false, failureRedirect: '/login-failed' }),
    (req, res) => {
        const token = generateToken(req.user.id, req.user.role);

        res.status(200).json({
            message: "Google Login Successful",
            token: token,
            user: { id: req.user.id, email: req.user.email, role: req.user.role }
        });
    }
);

module.exports = router;