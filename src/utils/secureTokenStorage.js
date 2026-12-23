import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

const EMPLOYEE_TOKEN_KEY = "employeeToken";

const isWeb = Platform.OS === "web";

// In-memory cache avoids repeated hardware SecureStore round-trips per screen/action
let cachedEmployeeToken;

/**
 * Retrieves the Employee JWT from hardware-backed SecureStore on iOS/Android.
 * Automatically migrates any legacy AsyncStorage token into SecureStore on first read
 * so active sessions remain signed in seamlessly.
 */
export const getEmployeeToken = async () => {
  if (cachedEmployeeToken !== undefined) {
    return cachedEmployeeToken;
  }
  try {
    if (isWeb && typeof window !== "undefined") {
      const sessionVal = window.sessionStorage?.getItem(EMPLOYEE_TOKEN_KEY);
      if (sessionVal) {
        cachedEmployeeToken = sessionVal;
        return sessionVal;
      }
      const legacyWeb = await AsyncStorage.getItem(EMPLOYEE_TOKEN_KEY);
      if (legacyWeb) {
        window.sessionStorage?.setItem(EMPLOYEE_TOKEN_KEY, legacyWeb);
        await AsyncStorage.removeItem(EMPLOYEE_TOKEN_KEY).catch(() => {});
        cachedEmployeeToken = legacyWeb;
        return legacyWeb;
      }
      cachedEmployeeToken = null;
      return null;
    }

    const secureVal = await SecureStore.getItemAsync(EMPLOYEE_TOKEN_KEY);
    if (secureVal) {
      cachedEmployeeToken = secureVal;
      AsyncStorage.removeItem(EMPLOYEE_TOKEN_KEY).catch(() => {});
      return secureVal;
    }

    const legacyToken = await AsyncStorage.getItem(EMPLOYEE_TOKEN_KEY);
    if (legacyToken) {
      cachedEmployeeToken = legacyToken;
      await SecureStore.setItemAsync(EMPLOYEE_TOKEN_KEY, legacyToken);
      await AsyncStorage.removeItem(EMPLOYEE_TOKEN_KEY).catch(() => {});
      return legacyToken;
    }
    cachedEmployeeToken = null;
    return null;
  } catch {
    return AsyncStorage.getItem(EMPLOYEE_TOKEN_KEY).catch(() => null);
  }
};

/**
 * Persists the Employee JWT in SecureStore and removes any plaintext copy from AsyncStorage.
 */
export const setEmployeeToken = async (token) => {
  const clean = token ? String(token) : "";
  if (!clean) {
    return clearEmployeeToken();
  }
  cachedEmployeeToken = clean;
  try {
    if (isWeb && typeof window !== "undefined") {
      window.sessionStorage?.setItem(EMPLOYEE_TOKEN_KEY, clean);
      await AsyncStorage.removeItem(EMPLOYEE_TOKEN_KEY).catch(() => {});
      return;
    }
    await SecureStore.setItemAsync(EMPLOYEE_TOKEN_KEY, clean);
    await AsyncStorage.removeItem(EMPLOYEE_TOKEN_KEY).catch(() => {});
  } catch {
    await AsyncStorage.setItem(EMPLOYEE_TOKEN_KEY, clean);
  }
};

/**
 * Clears the Employee JWT from both SecureStore and AsyncStorage.
 */
export const clearEmployeeToken = async () => {
  cachedEmployeeToken = null;
  try {
    if (isWeb && typeof window !== "undefined") {
      window.sessionStorage?.removeItem(EMPLOYEE_TOKEN_KEY);
    } else {
      await SecureStore.deleteItemAsync(EMPLOYEE_TOKEN_KEY).catch(() => {});
    }
  } finally {
    await AsyncStorage.removeItem(EMPLOYEE_TOKEN_KEY).catch(() => {});
  }
};
