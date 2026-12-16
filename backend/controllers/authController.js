const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Activity = require('../models/Activity');
const { sendAdminNotification, ADMIN_EMAIL } = require('../services/emailService');
const { getJwtSecret, isProductionEnv } = require('../config/env');

const AUTH_COOKIE_NAME = 'hub_auth_token';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const generateToken = (id) => {
  return jwt.sign({ id }, getJwtSecret(), {
    expiresIn: '30d',
  });
};

const getAuthCookieOptions = (req) => {
  const isSecure = Boolean(isProductionEnv() || req.secure || req.headers['x-forwarded-proto'] === 'https');
  return {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
    maxAge: THIRTY_DAYS_MS,
    path: '/',
  };
};

const setAuthCookie = (res, req, token) => {
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions(req));
};

const serializeUser = (user) => ({
  id: user._id,
  _id: user._id,
  name: user.name,
  email: user.email,
  college: user.college,
  branch: user.branch,
  year: user.year,
  semester: user.semester,
  streak: user.streak,
  role: user.role || 'student',
  lastLogin: user.lastLogin,
  lastActive: user.lastActive,
  loginCount: user.loginCount,
  modulesUsed: user.modulesUsed,
  createdAt: user.createdAt,
});

// @desc    Register a new student
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res) => {
  try {
    const { name, email, password, confirmPassword } = req.body;
    let { college, branch, year, semester } = req.body;

    // Validate presence of core required fields
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Full name, email, and password are required.',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Prevent anyone from registering as or with the admin email
    if (normalizedEmail === ADMIN_EMAIL.toLowerCase() || normalizedEmail === 'shaikjailabdin21@gmail.com' || normalizedEmail === 'admin@hub.edu') {
      return res.status(403).json({
        success: false,
        message: 'Administrator accounts cannot be registered publicly. Please log in directly with your admin credentials.',
      });
    }

    // Validate email format
    const emailRegex = /^\S+@\S+\.\S+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
      });
    }

    // Validate password confirmation if provided
    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match.',
      });
    }

    // Validate password length
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email address already exists. Please log in.',
      });
    }

    // Hash password with bcrypt
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Apply resilient defaults for optional educational fields if omitted
    college = (college && String(college).trim()) || 'Global Institute of Technology';
    branch = (branch && String(branch).trim()) || 'Computer Science and Engineering';
    year = (year && String(year).trim()) || '1st Year';
    semester = (semester && String(semester).trim()) || '1st Semester';

    // Create user strictly with role: 'student' (Requirement: Students/users must never receive Admin permissions)
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      college,
      branch,
      year,
      semester,
      streak: 7,
      role: 'student',
      lastLogin: new Date(),
      lastActive: new Date(),
      loginCount: 1,
      modulesUsed: ['Auth'],
    });

    // Record registration activity in DB
    await Activity.create({
      user: user._id,
      userName: user.name,
      userEmail: user.email,
      type: 'registration',
      module: 'Auth',
      details: { college, branch, year },
      ipAddress: req.ip || '',
    }).catch((e) => console.error('[Activity] Error logging registration:', e.message));

    // Send instant admin email notification
    sendAdminNotification({
      title: 'New Student Registration',
      userName: user.name,
      userEmail: user.email,
      activityType: 'Student Registration',
      details: {
        college: user.college,
        branch: user.branch,
        year: user.year,
        registeredAt: user.createdAt,
      },
    }).catch((e) => console.error('[Email Notification Error]:', e.message));

    const token = generateToken(user._id);
    setAuthCookie(res, req, token);

    return res.status(201).json({
      success: true,
      message: 'Account successfully registered!',
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    console.error('[Register Error]:', error);
    
    // Check if it's a MongoDB Timeout or connection error
    if (error.name === 'MongooseError' || error.message.includes('timed out')) {
      return res.status(500).json({
        success: false,
        message: 'Database connection failed. Please check your MongoDB configuration.',
        error: error.message
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Server error during registration. Please try again later.',
      error: error.message
    });
  }
};

// @desc    Authenticate user (student or admin) & get token
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please enter both email and password.',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const adminEmail = (process.env.ADMIN_EMAIL || 'shaikjailabdin21@gmail.com').toLowerCase().trim();
    const adminDemoPass = process.env.ADMIN_PASSWORD || 'admin123';

    // Check for user
    let user = await User.findOne({ email: normalizedEmail });

    // Auto-provision specified Admin account if not yet in database
    if (!user && (normalizedEmail === adminEmail || normalizedEmail === 'shaikjailabdin21@gmail.com')) {
      const salt = await bcrypt.genSalt(10);
      const adminPass = await bcrypt.hash(adminDemoPass, salt);
      user = await User.create({
        name: 'Shaik Jailabdin',
        email: normalizedEmail,
        password: adminPass,
        role: 'admin',
        college: 'Hub Learning Administration',
        branch: 'System Architecture',
        year: 'Faculty / Admin',
        semester: 'Staff',
        streak: 30,
        loginCount: 0,
        modulesUsed: ['Admin Dashboard', 'Project Hub', 'Technical Hub'],
      });
      console.log(`[Auth] Auto-provisioned designated admin account: ${normalizedEmail}`);
    }

    // Secondary fallback for legacy admin@hub.edu demo
    if (!user && (normalizedEmail === 'admin@hub.edu' || normalizedEmail === 'administrator@hub.edu')) {
      const salt = await bcrypt.genSalt(10);
      const adminPass = await bcrypt.hash('admin123', salt);
      user = await User.create({
        name: 'Platform Administrator',
        email: 'admin@hub.edu',
        password: adminPass,
        role: 'admin',
        college: 'Hub Learning Administration',
        branch: 'System Engineering',
        year: 'Faculty / Admin',
        semester: 'Staff',
        streak: 30,
        loginCount: 0,
      });
    }

    // Demo student fallback alias
    if (!user && (normalizedEmail === 'alex.student@hub.edu' || normalizedEmail === 'demo@hub.edu')) {
      user = await User.findOne({ email: 'student@hub.edu' });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password. Please verify your credentials.',
      });
    }

    // Check password securely using bcrypt comparison
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password. Please verify your credentials.',
      });
    }

    // Update login count and timestamps
    const isFirstLogin = !user.loginCount || user.loginCount === 0;
    user.loginCount = (user.loginCount || 0) + 1;
    user.lastLogin = new Date();
    user.lastActive = new Date();
    if (!user.modulesUsed) user.modulesUsed = [];
    if (!user.modulesUsed.includes('Auth')) user.modulesUsed.push('Auth');
    await user.save();

    // Log Activity
    await Activity.create({
      user: user._id,
      userName: user.name,
      userEmail: user.email,
      type: isFirstLogin ? 'first_login' : 'login',
      module: 'Auth',
      details: { role: user.role, loginCount: user.loginCount },
      ipAddress: req.ip || '',
    }).catch(() => {});

    // Notification condition: user logs in for the first time
    if (isFirstLogin && user.role !== 'admin') {
      sendAdminNotification({
        title: 'User First-Time Login',
        userName: user.name,
        userEmail: user.email,
        activityType: 'First Login',
        details: {
          college: user.college,
          branch: user.branch,
          time: user.lastLogin,
        },
      }).catch((e) => console.error('[Email Notification Error]:', e.message));
    }

    const token = generateToken(user._id);
    setAuthCookie(res, req, token);

    return res.status(200).json({
      success: true,
      message: 'Successfully logged in!',
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    console.error('[Login Error]:', error);
    
    if (error.name === 'MongooseError' || error.message.includes('timed out')) {
      return res.status(500).json({
        success: false,
        message: 'Database connection failed. Please check your MongoDB configuration.',
        error: error.message
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Server error during login. Please try again later.',
      error: error.message
    });
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User profile not found.',
      });
    }

    return res.status(200).json({
      success: true,
      user: serializeUser(user),
    });
  } catch (error) {
    console.error('[GetMe Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve user profile.',
    });
  }
};

// @desc    Update current user's basic profile
// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User profile not found.',
      });
    }

    const { name, college, branch, year, semester } = req.body;
    if (name && String(name).trim()) user.name = String(name).trim();
    if (college !== undefined) user.college = String(college).trim();
    if (branch !== undefined) user.branch = String(branch).trim();
    if (year !== undefined) user.year = String(year).trim();
    if (semester !== undefined) user.semester = String(semester).trim();
    user.lastActive = new Date();

    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: serializeUser(user),
    });
  } catch (error) {
    console.error('[UpdateProfile Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update profile.',
    });
  }
};

// @desc    Clear auth session cookie on logout
// @route   POST /api/auth/logout
// @access  Public
const logout = (req, res) => {
  const cookieOpts = getAuthCookieOptions(req);
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: cookieOpts.httpOnly,
    secure: cookieOpts.secure,
    sameSite: cookieOpts.sameSite,
    path: '/',
  });
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
};

// @desc    Forgot password – generate reset token
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your email address.',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      // For security, don't reveal whether the email exists
      return res.status(200).json({
        success: true,
        message: 'If an account with that email exists, a password reset link has been sent.',
      });
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');

    // Hash the token and store it on the user
    user.resetPasswordToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');
    user.resetPasswordExpire = Date.now() + 60 * 60 * 1000; // 1 hour

    await user.save();

    // Log the token only in development (never leak reset tokens into production logs)
    if (!isProductionEnv()) {
      console.log(`[Auth] Password reset token for ${normalizedEmail}: ${resetToken}`);
    }

    return res.status(200).json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent.',
      // Include resetToken in response for development/testing purposes only
      resetToken: !isProductionEnv() ? resetToken : undefined,
    });
  } catch (error) {
    console.error('[ForgotPassword Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while processing password reset request.',
    });
  }
};

// @desc    Reset password using token
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return res.status(400).json({
        success: false,
        message: 'Reset token and new password are required.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    // Hash the incoming token to compare against stored hash
    const hashedToken = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired reset token. Please request a new password reset.',
      });
    }

    // Hash the new password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(password, salt);

    // Clear reset token fields
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save();

    console.log(`[Auth] Password successfully reset for: ${user.email}`);

    return res.status(200).json({
      success: true,
      message: 'Password has been reset successfully. You can now log in with your new password.',
    });
  } catch (error) {
    console.error('[ResetPassword Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while resetting password.',
    });
  }
};

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  forgotPassword,
  resetPassword,
};
