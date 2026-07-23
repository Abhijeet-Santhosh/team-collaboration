"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { OrbitMark } from "@/components/brand/OrbitMark";
import { createClient } from "@/lib/supabase/client";

function VerificationBanner() {
    const params = useSearchParams();
    const verified = params.get("verified");

    if (verified === "1") {
        return (
            <div className="mb-4 p-3 rounded-md bg-brand-500/10 text-brand-300 text-sm text-center border border-brand-500/20">
                Email verified! You can now sign in.
            </div>
        );
    }
    if (verified === "0") {
        return (
            <div className="mb-4 p-3 rounded-md bg-red-500/10 text-red-300 text-sm text-center border border-red-500/20">
                That verification link is invalid or has expired.
            </div>
        );
    }
    return null;
}

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const router = useRouter();
    const { refresh } = useAuth();

    const handleGoogleLogin = async () => {
        setError(null);
        setGoogleLoading(true);
        const supabase = createClient();
        const { error } = await supabase.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: `${window.location.origin}/auth/callback` },
        });
        if (error) {
            setError(error.message);
            setGoogleLoading(false);
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);

        try {
            const res = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to login");

            await refresh();
            router.push("/");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to login");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="brand-surface min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-md w-full space-y-8 bg-white/5 backdrop-blur-xl p-8 rounded-2xl shadow-2xl border border-white/10">
                <div>
                    <OrbitMark className="h-10 w-16 mx-auto text-brand-400" />
                    <h2 className="mt-4 text-center text-3xl font-bold tracking-tight text-white">
                        DM Projects
                    </h2>
                    <p className="mt-2 text-center text-sm text-white/50">
                        Sign in to your account
                    </p>
                </div>

                <Suspense fallback={null}>
                    <VerificationBanner />
                </Suspense>

                <form className="mt-8 space-y-6" onSubmit={handleLogin}>
                    <div className="space-y-4">
                        <div>
                            <label htmlFor="email-address" className="sr-only">Email address</label>
                            <input
                                id="email-address"
                                name="email"
                                type="email"
                                autoComplete="email"
                                required
                                className="block w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/15 placeholder-white/40 text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 sm:text-sm"
                                placeholder="Email address"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>
                        <div>
                            <label htmlFor="password" className="sr-only">Password</label>
                            <input
                                id="password"
                                name="password"
                                type="password"
                                autoComplete="current-password"
                                required
                                className="block w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/15 placeholder-white/40 text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 sm:text-sm"
                                placeholder="Password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="text-right -mt-2">
                        <Link href="/forgot-password" className="text-sm font-medium text-brand-400 hover:text-brand-300">
                            Forgot password?
                        </Link>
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
                            {loading ? "Signing in..." : "Sign in"}
                        </button>
                    </div>

                    <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-white/10" />
                        </div>
                        <div className="relative flex justify-center text-xs">
                            <span className="px-2 bg-transparent text-white/40">or</span>
                        </div>
                    </div>

                    <div>
                        <button
                            type="button"
                            onClick={handleGoogleLogin}
                            disabled={googleLoading}
                            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 border border-white/15 text-sm font-semibold rounded-lg text-white bg-white/5 hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-transparent focus:ring-brand-400 disabled:opacity-50 transition-colors"
                        >
                            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                                <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.47c-.28 1.5-1.13 2.78-2.4 3.63v3h3.88c2.27-2.09 3.57-5.17 3.57-8.82z" />
                                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3c-1.08.72-2.45 1.15-4.05 1.15-3.11 0-5.75-2.1-6.69-4.93H1.3v3.1C3.26 21.3 7.31 24 12 24z" />
                                <path fill="#FBBC05" d="M5.31 14.31A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.58.4-2.31V6.59H1.3A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.3 5.41l4.01-3.1z" />
                                <path fill="#EA4335" d="M12 4.75c1.76 0 3.35.6 4.6 1.79l3.45-3.45C17.94 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.3 6.59l4.01 3.1c.94-2.83 3.58-4.94 6.69-4.94z" />
                            </svg>
                            {googleLoading ? "Redirecting..." : "Sign in with Google"}
                        </button>
                    </div>

                    <p className="text-center text-sm text-white/50">
                        Don&apos;t have an account?{" "}
                        <Link href="/signup" className="font-medium text-brand-400 hover:text-brand-300">
                            Sign up
                        </Link>
                    </p>
                </form>
            </div>
        </div>
    );
}
