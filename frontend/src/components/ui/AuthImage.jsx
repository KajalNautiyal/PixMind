import React, { useEffect, useState } from 'react';
import api from '../../services/api';

const resolveProtectedApiPath = (src) => {
  if (!src) return null;
  if (/^https?:\/\//i.test(src) || src.startsWith('blob:') || src.startsWith('data:')) {
    return null;
  }
  if (src.startsWith('/uploads/')) {
    const filename = src.split('/').pop();
    return `/photos/media/${encodeURIComponent(filename)}`;
  }
  return src;
};

/**
 * Renders external/CDN images directly and loads protected backend media
 * (face crops and legacy local uploads) via authenticated Axios blob requests.
 */
export default function AuthImage({ src, alt = '', className = '', fallback = null, ...props }) {
  const apiPath = resolveProtectedApiPath(src);
  const [blobUrl, setBlobUrl] = useState(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
    if (!apiPath) {
      setBlobUrl(null);
      return;
    }

    let isMounted = true;
    let createdUrl = null;
    const controller = new AbortController();

    api
      .get(apiPath, { responseType: 'blob', signal: controller.signal })
      .then((res) => {
        if (!isMounted) return;
        createdUrl = URL.createObjectURL(res.data);
        setBlobUrl(createdUrl);
      })
      .catch((err) => {
        if (!isMounted || err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        setHasError(true);
      });

    return () => {
      isMounted = false;
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [apiPath]);

  const effectiveSrc = apiPath ? blobUrl : src;

  if (!src || hasError) {
    return fallback || <div className={`bg-gray-100 ${className}`} />;
  }

  if (apiPath && !effectiveSrc) {
    return <div className={`bg-gray-100 animate-pulse ${className}`} />;
  }

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      className={className}
      onError={() => setHasError(true)}
      {...props}
    />
  );
}
