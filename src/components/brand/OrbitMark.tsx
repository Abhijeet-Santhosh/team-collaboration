export function OrbitMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 300 200" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            <path
                fillRule="evenodd"
                fill="currentColor"
                d="M 98,100 A 52,52 0 1,1 202,100 A 52,52 0 1,1 98,100 Z M 239.42,71.82 A 105,16 -15 1,1 36.58,126.18 A 105,16 -15 1,1 239.42,71.82 Z"
            />
        </svg>
    );
}
