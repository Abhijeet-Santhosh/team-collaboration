"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { OrbitMark } from "@/components/brand/OrbitMark";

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
    const router = useRouter();
    const { refresh } = useAuth();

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
