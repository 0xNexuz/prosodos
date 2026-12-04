import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for phones: the same receipt mark, drawn large. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#161616" }}>
        <svg width="150" height="150" viewBox="0 0 64 64">
          <path d="M17 13h30a4 4 0 0 1 4 4v33l-5.67 5-5.67-5-5.66 5-5.67-5-5.66 5L17 50V17a4 4 0 0 1 0-4z" fill="#fbf9f4" />
          <path d="M26 44V21h8.6a7.3 7.3 0 0 1 0 14.6H26" fill="none" stroke="#161616" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="45" cy="42" r="4.2" fill="#c9241b" />
        </svg>
      </div>
    ),
    size,
  );
}
