export default function MonthLoading() {
  return (
    <div className="flex items-center justify-center min-h-[80vh]">
      <div className="dot-spinner">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="dot-spinner__dot"
            style={{
              animationDelay: `${i * 0.15}s`,
              transform: `rotate(${i * 45}deg) translateY(-18px)`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
