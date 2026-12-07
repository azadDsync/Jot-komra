"use client";

export function PixelSprout({
  size = 24,
  className = "",
  withSoil = false,
  withSparkle = false,
}: {
  size?: number;
  className?: string;
  withSoil?: boolean;
  withSparkle?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {/* Left leaf outline & fill */}
      <rect x="2" y="4" width="4" height="1" fill="#3D302B" />
      <rect x="1" y="5" width="1" height="2" fill="#3D302B" />
      <rect x="6" y="5" width="1" height="2" fill="#3D302B" />
      <rect x="2" y="7" width="4" height="1" fill="#3D302B" />
      <rect x="2" y="5" width="4" height="2" fill="#7AD15E" />
      <rect x="2" y="5" width="2" height="1" fill="#A6E882" />

      {/* Right leaf outline & fill */}
      <rect x="9" y="3" width="4" height="1" fill="#3D302B" />
      <rect x="8" y="4" width="1" height="2" fill="#3D302B" />
      <rect x="13" y="4" width="1" height="2" fill="#3D302B" />
      <rect x="9" y="6" width="4" height="1" fill="#3D302B" />
      <rect x="9" y="4" width="4" height="2" fill="#5CB847" />
      <rect x="10" y="4" width="2" height="1" fill="#92DF71" />

      {/* Center stem */}
      <rect x="7" y="6" width="1" height="5" fill="#3D302B" />
      <rect x="6" y="7" width="1" height="4" fill="#529C3C" />
      <rect x="8" y="6" width="1" height="5" fill="#529C3C" />
      <rect x="7" y="7" width="1" height="4" fill="#7AD15E" />

      {/* Base stem / optional warm soil mound */}
      {withSoil ? (
        <>
          <rect x="4" y="11" width="7" height="1" fill="#3D302B" />
          <rect x="3" y="12" width="1" height="2" fill="#3D302B" />
          <rect x="11" y="12" width="1" height="2" fill="#3D302B" />
          <rect x="4" y="13" width="7" height="1" fill="#3D302B" />
          <rect x="4" y="12" width="7" height="1" fill="#8C583A" />
        </>
      ) : (
        <rect x="5" y="11" width="5" height="1" fill="#3D302B" />
      )}

      {/* Optional corner sparkle */}
      {withSparkle && (
        <>
          <rect x="14" y="1" width="1" height="1" fill="#F4D86C" />
          <rect x="13" y="2" width="1" height="1" fill="#3D302B" />
          <rect x="15" y="2" width="1" height="1" fill="#3D302B" />
          <rect x="14" y="2" width="1" height="1" fill="#F4D86C" />
          <rect x="14" y="3" width="1" height="1" fill="#3D302B" />
        </>
      )}
    </svg>
  );
}

export function PixelSparkles({
  size = 20,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="crispEdges"
      className={`komra-sparkle ${className}`}
      aria-hidden="true"
    >
      {/* Larger pixel star */}
      <rect x="6" y="2" width="1" height="2" fill="#3D302B" />
      <rect x="6" y="9" width="1" height="2" fill="#3D302B" />
      <rect x="2" y="6" width="2" height="1" fill="#3D302B" />
      <rect x="9" y="6" width="2" height="1" fill="#3D302B" />
      <rect x="5" y="4" width="1" height="1" fill="#3D302B" />
      <rect x="7" y="4" width="1" height="1" fill="#3D302B" />
      <rect x="4" y="5" width="1" height="1" fill="#3D302B" />
      <rect x="8" y="5" width="1" height="1" fill="#3D302B" />
      <rect x="4" y="7" width="1" height="1" fill="#3D302B" />
      <rect x="8" y="7" width="1" height="1" fill="#3D302B" />
      <rect x="5" y="8" width="1" height="1" fill="#3D302B" />
      <rect x="7" y="8" width="1" height="1" fill="#3D302B" />
      <rect x="6" y="4" width="1" height="5" fill="#F4D86C" />
      <rect x="4" y="6" width="5" height="1" fill="#F4D86C" />
      <rect x="5" y="5" width="3" height="3" fill="#F4D86C" />

      {/* Smaller bottom-right pixel glint */}
      <rect x="13" y="10" width="1" height="1" fill="#3D302B" />
      <rect x="13" y="14" width="1" height="1" fill="#3D302B" />
      <rect x="11" y="12" width="1" height="1" fill="#3D302B" />
      <rect x="15" y="12" width="1" height="1" fill="#3D302B" />
      <rect x="13" y="11" width="1" height="3" fill="#F4D86C" />
      <rect x="12" y="12" width="3" height="1" fill="#F4D86C" />
    </svg>
  );
}

export function KomraNotebookBookIcon({
  size = 24,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {/* Sprout emerging from center of open book */}
      <rect x="6" y="4" width="4" height="1" fill="#3D302B" />
      <rect x="5" y="5" width="1" height="2" fill="#3D302B" />
      <rect x="10" y="5" width="1" height="2" fill="#3D302B" />
      <rect x="6" y="7" width="4" height="1" fill="#3D302B" />
      <rect x="6" y="5" width="4" height="2" fill="#7AD15E" />

      <rect x="14" y="3" width="4" height="1" fill="#3D302B" />
      <rect x="13" y="4" width="1" height="2" fill="#3D302B" />
      <rect x="18" y="4" width="1" height="2" fill="#3D302B" />
      <rect x="14" y="6" width="4" height="1" fill="#3D302B" />
      <rect x="14" y="4" width="4" height="2" fill="#5CB847" />

      <rect x="11" y="6" width="2" height="5" fill="#529C3C" />
      <rect x="10" y="7" width="1" height="3" fill="#3D302B" />
      <rect x="13" y="6" width="1" height="4" fill="#3D302B" />

      {/* Coral cover under open pages */}
      <rect x="2" y="19" width="20" height="2" fill="#3D302B" />
      <rect x="2" y="11" width="1" height="8" fill="#3D302B" />
      <rect x="21" y="11" width="1" height="8" fill="#3D302B" />
      <rect x="3" y="18" width="18" height="2" fill="#ED8E80" />

      {/* Left & right open notebook pages */}
      <rect x="3" y="9" width="8" height="1" fill="#3D302B" />
      <rect x="13" y="9" width="8" height="1" fill="#3D302B" />
      <rect x="11" y="10" width="2" height="1" fill="#3D302B" />
      <rect x="3" y="10" width="8" height="8" fill="#FFF8E7" />
      <rect x="13" y="10" width="8" height="8" fill="#FFF8E7" />
      <rect x="11" y="11" width="2" height="7" fill="#E8D8BE" />

      {/* Subtle page lines */}
      <rect x="5" y="12" width="4" height="1" fill="#C9B7A2" />
      <rect x="5" y="14" width="5" height="1" fill="#C9B7A2" />
      <rect x="14" y="12" width="5" height="1" fill="#C9B7A2" />
      <rect x="15" y="14" width="4" height="1" fill="#C9B7A2" />
    </svg>
  );
}
