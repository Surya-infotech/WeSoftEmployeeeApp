import Constants from "expo-constants";

export const getHrmsBackendUrl = () =>
  Constants.expoConfig?.extra?.BACKEND_URL ||
  Constants.manifest?.extra?.BACKEND_URL ||
  process.env.EXPO_PUBLIC_BACKEND_URL ||
  "";

export const isHrmsLockedError = (status, data) => {
  if (status !== 403) return false;
  const msg = String(data?.message || "").toLowerCase();
  return msg.includes("hrms") || msg.includes("subscription");
};

/**
 * Safely retrieve device GPS coordinates for mobile clock-in geofence checks.
 * Checks recent cached position first and bounds live GPS fixes with a timeout
 * so clock-in never stalls indefinitely waiting on hardware GPS.
 */
export const getDeviceGeoCoordinates = async ({ timeoutMs = 4000 } = {}) => {
  try {
    // Dynamic require prevents crashes if running inside an older prebuilt dev client
    const Location = require("expo-location");
    if (Location?.requestForegroundPermissionsAsync && Location?.getCurrentPositionAsync) {
      let status = "undetermined";
      if (Location.getForegroundPermissionsAsync) {
        const perm = await Location.getForegroundPermissionsAsync();
        status = perm?.status || "undetermined";
      }
      if (status !== "granted") {
        const req = await Location.requestForegroundPermissionsAsync();
        status = req?.status || "denied";
      }
      if (status !== "granted") {
        return { granted: false, coords: null, reason: "permission_denied" };
      }

      if (Location.getLastKnownPositionAsync) {
        try {
          const lastKnown = await Location.getLastKnownPositionAsync({
            maxAge: 60000,
            requiredAccuracy: 500,
          });
          if (
            lastKnown?.coords &&
            Number.isFinite(lastKnown.coords.latitude) &&
            Number.isFinite(lastKnown.coords.longitude)
          ) {
            return {
              granted: true,
              coords: { lat: lastKnown.coords.latitude, lng: lastKnown.coords.longitude },
            };
          }
        } catch {
          // Ignore and fall back to live position
        }
      }

      let timerId = null;
      try {
        const pos = await Promise.race([
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy?.Balanced || 3,
          }),
          new Promise((_, reject) => {
            timerId = setTimeout(() => reject(new Error("gps_timeout")), timeoutMs);
          }),
        ]);
        if (pos?.coords && Number.isFinite(pos.coords.latitude) && Number.isFinite(pos.coords.longitude)) {
          return {
            granted: true,
            coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          };
        }
      } finally {
        if (timerId) clearTimeout(timerId);
      }
    }
  } catch {
    // Fall through to navigator.geolocation
  }

  if (typeof navigator !== "undefined" && navigator.geolocation?.getCurrentPosition) {
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (pos?.coords && Number.isFinite(pos.coords.latitude) && Number.isFinite(pos.coords.longitude)) {
            resolve({ granted: true, coords: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
          } else {
            resolve({ granted: false, coords: null, reason: "unavailable" });
          }
        },
        () => resolve({ granted: false, coords: null, reason: "permission_denied" }),
        { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60000 }
      );
    });
  }

  return { granted: false, coords: null, reason: "unavailable" };
};
