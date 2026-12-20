"use client";

import Image from "next/image";
import { useState } from "react";
import { getStorageUrl, type User } from "@/lib/api";

type UserAvatarProps = {
  user: User;
  /** Width and height in pixels; `className` sets the displayed size. */
  size: number;
  className: string;
  /** Extra classes for the first letter shown when there is no photo. */
  fallbackClassName: string;
  alt?: string;
};

/** The user's photo, or the first letter of their name when there is none. */
export function UserAvatar({
  user,
  size,
  className,
  fallbackClassName,
  alt = "",
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = getStorageUrl(user.profile?.avatar);

  if (url && url !== failedUrl) {
    return (
      <Image
        src={url}
        alt={alt}
        width={size}
        height={size}
        unoptimized
        onError={() => setFailedUrl(url)}
        className={`shrink-0 object-cover ${className}`}
      />
    );
  }

  return (
    <span className={`flex shrink-0 items-center justify-center ${className} ${fallbackClassName}`}>
      {user.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
