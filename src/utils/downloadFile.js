// File: src/utils/downloadFile.js
// Save a file returned by the API (requested with responseType: 'blob').

/**
 * When a blob request fails, axios hands back the JSON error body as a Blob.
 * Read it so the user sees the server's message instead of a generic one.
 */
export const blobErrorMessage = async (error, fallback = 'Download failed') => {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const parsed = JSON.parse(await data.text());
      if (parsed?.message) return parsed.message;
    } catch (_) {
      /* not JSON — fall through */
    }
    return fallback;
  }
  return data?.message || (error?.response ? fallback : 'Network error. Please check your connection.');
};

const fileNameFromHeader = (header) => {
  if (!header) return null;
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);
  return match ? decodeURIComponent(match[1]) : null;
};

/**
 * @param {Promise} request       axios call made with { responseType: 'blob' }
 * @param {string} fallbackName   used when the server's file name is not readable
 * @param {string} [expectedType] e.g. 'application/pdf'; rejects anything else
 * @returns {Promise<string>} the saved file name
 */
export const downloadFromApi = async (request, fallbackName, expectedType = 'application/pdf') => {
  const response = await request;
  const blob = response.data;
  if (!(blob instanceof Blob) || blob.size === 0) {
    throw new Error('The server returned an empty file');
  }
  if (expectedType && blob.type && !blob.type.startsWith(expectedType)) {
    throw new Error('The server returned an unexpected file type');
  }

  const fileName = fileNameFromHeader(response.headers?.['content-disposition']) || fallbackName;
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the URL.
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  return fileName;
};

export default downloadFromApi;
