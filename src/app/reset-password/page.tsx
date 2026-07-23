"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { OrbitMark } from "@/components/brand/OrbitMark";
import { createClient } from "@/lib/supabase/client";

const inputClass = "mt-1 block w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/15 placeholder-white/40 text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 sm:text-sm";
const labelClass = "block text-sm font-medium text-white/70";

export default function ResetPasswordPage() {
    const [ready, setReady] = useState(false);
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [done, setDone] = useState(false);
    const router = useRouter();

    useEffect(() => {
        const supabase = createClient();

        supabase.auth.getUser().then(({ data }) => {
            if (data.user) setReady(true);
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
            if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
        });

        return () => subscription.unsubscribe();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (password !== confirmPassword) {
            setError("Passwords do not match");
            return;
        }
        if (password.length < 8) {
            setError("Password must be at least 8 characters");
            return;
        }

        setLoading(true);
        try {
            const supabase = createClient();
            const { error } = await supabase.auth.updateUser({ password });
            if (error) throw error;
            setDone(true);
            setTimeout(() => router.push("/"), 1500);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to reset password");
        } finally {
            setLoading(false);
        }
    };

    if (done) {
        return (
            <div className="brand-surface min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
                <div className="max-w-md w-full space-y-6 bg-white/5 backdrop-blur-xl p-8 rounded-2xl shadow-2xl border border-white/10 text-center">
                    <OrbitMark className="h-8 w-12 mx-auto text-brand-400" />
                    <h2 className="text-2xl font-bold text-white">Password updated</h2>
                    <p className="text-sm text-white/60">Redirecting you in...</p>
                </div>
            </div>
        );
    }

    if (!ready) {
        return (
            <div className="brand-surface min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
                <div className="max-w-md w-full space-y-6 bg-white/5 backdrop-blur-xl p-8 rounded-2xl shadow-2xl border border-white/10 text-center">
                    <OrbitMark className="h-8 w-12 mx-auto text-brand-400" />
                    <p className="text-sm text-white/60">
                        Verifying your reset link... If this doesn&apos;t update, the link may have expired -{" "}
                        <Link href="/forgot-password" className="font-medium text-brand-400 hover:text-brand-300">
                            request a new one
                        </Link>.
                    </p>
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
                        Set a new password
                    </h2>
                </div>

                <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
                    <div>
                        <label htmlFor="password" className={labelClass}>New password</label>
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
                            {loading ? "Updating..." : "Update password"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
