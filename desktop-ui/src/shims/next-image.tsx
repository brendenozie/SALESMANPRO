import React from "react";

interface NextImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string | { src: string };
  alt: string;
  fill?: boolean;
  priority?: boolean;
  unoptimized?: boolean;
  quality?: number;
  placeholder?: string;
  blurDataURL?: string;
}

export default function Image({
  src,
  alt,
  fill,
  priority: _p,
  unoptimized: _u,
  quality: _q,
  placeholder: _ph,
  blurDataURL: _b,
  style,
  className,
  ...rest
}: NextImageProps) {
  const resolvedSrc = typeof src === "string" ? src : src?.src || "";
  const fillStyle: React.CSSProperties = fill
    ? { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", ...style }
    : style || {};

  return <img src={resolvedSrc} alt={alt || ""} style={fillStyle} className={className} loading="lazy" {...rest} />;
}
