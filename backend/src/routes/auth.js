// server/src/routes/auth.js
import express from "express";
import passport from "passport";
import bcrypt from "bcryptjs";
import User from "../models/User.js";

const router = express.Router();

// Google OAuth login request
router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"] })
);

// Google OAuth callback
router.get(
  "/google/callback",
  passport.authenticate("google", {
    failureRedirect: "/auth/login/failed",
    session: true,
  }),
  (req, res) => {
    // Redirect to frontend after successful login
    res.redirect(process.env.CLIENT_URL);
  }
);

// Local Signup
router.post("/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: "Please provide all required fields" });
    }

    let user = await User.findOne({ email });

    if (user) {
      if (user.googleId && !user.password) {
        return res.status(400).json({ success: false, message: "Email already registered with Google. Please log in using Google." });
      }
      return res.status(400).json({ success: false, message: "User already exists with this email" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    user = new User({
      name,
      email,
      password: hashedPassword,
    });

    await user.save();

    // Log the user in after signup
    req.login(user, (err) => {
      if (err) {
        return res.status(500).json({ success: false, message: "Error logging in after signup" });
      }
      return res.status(201).json({ success: true, user: { id: user._id, name: user.name, email: user.email } });
    });
  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).json({ success: false, message: "Server error during signup" });
  }
});

// Local Login
router.post("/login", (req, res, next) => {
  passport.authenticate("local", (err, user, info) => {
    if (err) return res.status(500).json({ success: false, message: "Server error" });
    if (!user) return res.status(401).json({ success: false, message: info.message || "Invalid credentials" });
    
    req.login(user, (err) => {
      if (err) return res.status(500).json({ success: false, message: "Error establishing session" });
      return res.status(200).json({ success: true, user: { id: user._id, name: user.name, email: user.email } });
    });
  })(req, res, next);
});

// Login success
router.get("/login/success", async (req, res) => {
  if (req.user) {
    // Backfill createdAt for old users if missing
    if (!req.user.createdAt) {
      try {
        // Use lastLogin or current time as fallback
        const fallbackDate = req.user.lastLogin || new Date();
        // We need to bypass mongoose timestamps if we want to set a specific date,
        // but since we are just backfilling, setting it to a date is fine.
        // However, Mongoose timestamps option might override 'createdAt' on save if it thinks it's a new doc,
        // but this is an update.
        // To be safe, we can use $set in update or just save.
        // Since req.user is a mongoose doc (from deserializeUser), we can try saving.
        // But 'createdAt' is immutable by default in Mongoose timestamps?
        // Actually, if it's missing, Mongoose will create it on save if timestamps: true.
        // But we want to set it to an OLD date if possible (lastLogin), not now.
        // Let's try to update it directly.

        req.user.createdAt = fallbackDate;
        await req.user.save();
      } catch (err) {
        console.error("Error backfilling createdAt:", err);
      }
    }

    const { _id, name, email, picture, accountType, createdAt, lastLogin } =
      req.user;
    res.json({
      success: true,
      user: {
        id: _id,
        name,
        email,
        picture,
        accountType: accountType || "Learner",
        createdAt,
        lastLogin,
      },
    });
  } else {
    res.status(401).json({ success: false, message: "Not authenticated" });
  }
});

// Login failed
router.get("/login/failed", (req, res) => {
  res.status(401).json({ success: false, message: "Google login failed" });
});

// Logout
router.get("/logout", (req, res, next) => {
  req.logout(function (err) {
    if (err) return next(err);

    // Destroy the session in the store
    req.session.destroy((err) => {
      if (err) return next(err);

      // Explicitly clear the cookie
      // Note: The options must match those used when setting the cookie (except maxAge/expires)
      res.clearCookie("connect.sid", {
        path: "/",
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
      });

      res.redirect(process.env.CLIENT_URL);
    });
  });
});

export default router;
