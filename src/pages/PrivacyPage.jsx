import { Link } from 'react-router-dom';
import { Camera, ArrowLeft } from 'lucide-react';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 py-12 px-4">
      <div className="max-w-2xl mx-auto bg-slate-900/90 border border-slate-800 rounded-2xl p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Camera className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold text-white">Snap Tree</span>
          </div>
          <Link
            to="/"
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
          </Link>
        </div>

        <h1 className="text-2xl font-bold text-white mb-2">Privacy Policy</h1>
        <p className="text-xs text-slate-400 mb-6">Last updated: December 2026</p>

        <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
          <p>
            <strong>Snap Tree</strong> is a shared team photo and video workspace. This Privacy
            Policy explains how we handle your account information when you sign in using Google
            OAuth or email authentication.
          </p>

          <h2 className="text-base font-semibold text-white pt-2">1. Information We Collect</h2>
          <p>
            When you sign in with Google, we only access your basic profile information—specifically
            your <strong>name</strong>, <strong>email address</strong>, and{' '}
            <strong>profile picture</strong>—to create your Snap Tree account and identify you
            within your teams.
          </p>

          <h2 className="text-base font-semibold text-white pt-2">2. How We Use Your Data</h2>
          <p>
            Your Google account details are used strictly for authentication, access control, and
            displaying your member attribution on uploaded photos, videos, and non-destructive edit
            histories. We do not sell, rent, or share your personal data with third parties.
          </p>

          <h2 className="text-base font-semibold text-white pt-2">3. Media & Data Deletion</h2>
          <p>
            Media uploaded to Snap Tree is stored securely via Supabase Storage with role-based
            permissions. Team owners and members can delete media or request account removal at any
            time by contacting{' '}
            <a
              href="mailto:snaptree.gallery@gmail.com"
              className="text-emerald-400 underline"
            >
              snaptree.gallery@gmail.com
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}