"use client";

import { useState } from "react";
import Link from "next/link";
import { OrbitMark } from "@/components/brand/OrbitMark";

const inputClass = "mt-1 block w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/15 placeholder-white/40 text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 sm:text-sm";
const labelClass = "block text-sm font-medium text-white/70";

export default function SignupPage() {
    const [companyName, setCompanyName] = useState("");
    const [displayName, setDisplayName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const handleSignup = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (password !== confirmPassword) {
            setError("Passwords do not match");
            return;
        }

        setLoading(true);
        try {
            const res = await fetch("/api/auth/signup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ companyName, displayName, email, password }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to sign up");

            setSubmitted(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to sign up");
        } finally {
            setLoading(false);
        }
    };

    if (submitted) {
        return (
            <div className="brand-surface min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
                <div className="max-w-md w-full space-y-6 bg-white/5 backdrop-blur-xl p-8 rounded-2xl shadow-2xl border border-white/10 text-center">
                    <OrbitMark className="h-8 w-12 mx-auto text-brand-400" />
                    <h2 className="text-2xl font-bold text-white">Check your email</h2>
                    <p className="text-sm text-white/60">
                        We&apos;ve sent a verification link to <span className="font-medium text-white">{email}</span>.
                        Click it to activate your account, then sign in.
                    </p>
                    <Link href="/login" className="inline-block font-medium text-brand-400 hover:text-brand-300">
                        Back to sign in
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="brand-surface min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-md w-full space-y-8 bg-white/5 backdrop-blur-xl p-8 rounded-2xl shadow-2xl border border-white/10">
                <div>
                    <OrbitMark className="h-9 w-14 mx-auto text-brand-400" />
                    <h2 className="mt-4 text-center text-3xl font-bold tracking-tight text-white">
                        Create your account
                    </h2>
                    <p className="mt-2 text-center text-sm text-white/50">
                        Sets up a new company workspace on DM Projects
                    </p>
                </div>

                <form className="mt-8 space-y-4" onSubmit={handleSignup}>
                    <div>
                        <label htmlFor="companyName" className={labelClass}>Company name</label>
                        <input
                            id="companyName"
                            type="text"
                            required
                            className={inputClass}
                            placeholder="Acme Construction LLC"
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                        />
                    </div>

                    <div>
                        <label htmlFor="displayName" className={labelClass}>Your name</label>
                        <input
                            id="displayName"
                            type="text"
                            required
                            className={inputClass}
                            placeholder="Jane Doe"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                        />
                    </div>

                    <div>
                        <label htmlFor="email" className={labelClass}>Email address</label>
                        <input
                            id="email"
                            type="email"
                            autoComplete="email"
                            required
                            className={inputClass}
                            placeholder="jane@acme.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="password" className={labelClass}>Password</label>
                            <input
                                id="password"
                                type="password"
                                autoComplete="new-password"
                                required
                                minLength={8}
                                className={inputClass}
                                placeholder="At least 8 characters"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>
                        <div>
                            <label htmlFor="confirmPassword" className={labelClass}>Confirm password</label>
                            <input
                                id="confirmPassword"
                                type="password"
                                autoComplete="new-password"
                                required
                                minLength={8}
                                className={inputClass}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                            />
                        </div>
                    </div>

                    {error && (
                        <div className="text-red-400 text-sm text-center">
                            {error}
                        </div>
                    )}

                    <div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="group relative w-full flex justify-center py-2.5 px-4 border border-transparent text-sm font-semibold rounded-lg text-brand-900 bg-brand-400 hover:bg-brand-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-transparent focus:ring-brand-400 disabled:opacity-50 transition-colors"
                        >
                            {loading ? "Creating account..." : "Sign up"}
                        </button>
                    </div>

                    <p className="text-center text-sm text-white/50">
                        Already have an account?{" "}
                        <Link href="/login" className="font-medium text-brand-400 hover:text-brand-300">
                            Sign in
                        </Link>
                    </p>
                </form>
            </div>
        </div>
    );
}
