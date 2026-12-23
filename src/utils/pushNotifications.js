import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createNavigationContainerRef } from "@react-navigation/native";
import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { AppState, Platform, DeviceEventEmitter } from "react-native";
import { useTranslation } from "../context/translation";
import {
    addPushPreviewNotification,
    getNavigationTargetForNotification,
    loadNotificationState,
    markAsRead,
} from "./notificationService";
import { getEmployeeToken } from "./secureTokenStorage";

export const navigationRef = createNavigationContainerRef();
let lastRegisteredSessionKey = null;
let registerInFlight = null;
let registerInFlightToken = null;
let didWarnExpoGoPush = false;

export const EMPLOYEE_PUSH_TOKEN_KEY = "SAVORYOPS_EMPLOYEE_PUSH_TOKEN";

const isAndroidExpoGo = () =>
    Platform.OS === "android" && typeof isRunningInExpoGo === "function" && isRunningInExpoGo();

const warnIfAndroidExpoGo = () => {
    if (!isAndroidExpoGo()) return false;
    if (!didWarnExpoGoPush) {
        didWarnExpoGoPush = true;
        console.warn(
            "[Push] Remote Android push tokens are unavailable inside Expo Go (removed in Expo SDK 53+). Build and install an Android APK or development build with google-services.json (for example: 'eas build -p android --profile preview') to store FCM tokens."
        );
    }
    return true;
};

const getBackendUrl = () =>
    Constants.expoConfig?.extra?.BACKEND_URL ||
    Constants.manifest?.extra?.BACKEND_URL ||
    "";

const getEasProjectId = () =>
    Constants.expoConfig?.extra?.eas?.projectId ||
    Constants.easConfig?.projectId ||
    undefined;

// Configure foreground presentation behavior for incoming employee notifications
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
    }),
});

const ensureAndroidNotificationChannel = async () => {
    if (Platform.OS !== "android") return;
    try {
        await Notifications.setNotificationChannelAsync("default", {
            name: "Employee Updates",
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: "#FF6B35",
        });
    } catch (err) {
        console.log("[Push] Failed to configure Android channel:", err?.message || err);
    }
};

/**
 * Retrieve a push notification token for the employee app.
 * Prefers native FCM device token on Android (when Firebase google-services.json is configured),
 * and falls back to Expo push token when projectId is configured.
 *
 * @param {object} [options]
 * @param {boolean} [options.requestPermission=true]
 * @returns {Promise<string|null>}
 */
export const getEmployeePushToken = async ({ requestPermission = true } = {}) => {
    try {
        if (warnIfAndroidExpoGo()) {
            return null;
        }

        const existing = await Notifications.getPermissionsAsync();
        let finalStatus = existing?.status;

        if (finalStatus !== "granted" && requestPermission) {
            const requested = await Notifications.requestPermissionsAsync();
            finalStatus = requested?.status;
        }

        if (finalStatus !== "granted") {
            console.log("[Push] Employee notification permission not granted:", finalStatus);
            return null;
        }

        await ensureAndroidNotificationChannel();

        const projectId = getEasProjectId();

        const tryNativeToken = async () => {
            try {
                const deviceToken = await Notifications.getDevicePushTokenAsync();
                const tokenValue =
                    typeof deviceToken?.data === "string" ? deviceToken.data.trim() : "";
                return tokenValue || null;
            } catch (nativeErr) {
                console.log(
                    "[Push] Native device push token unavailable:",
                    nativeErr?.message || nativeErr
                );
                return null;
            }
        };

        const tryExpoToken = async () => {
            if (!projectId) return null;
            try {
                const expoToken = await Notifications.getExpoPushTokenAsync({ projectId });
                const tokenValue =
                    typeof expoToken?.data === "string" ? expoToken.data.trim() : "";
                return tokenValue || null;
            } catch (expoErr) {
                console.log(
                    "[Push] Expo push token unavailable:",
                    expoErr?.message || expoErr
                );
                return null;
            }
        };

        // On iOS, Firebase Admin cannot directly target raw APNs hex without FCM iOS SDK,
        // so prefer ExponentPushToken first; on Android prefer native FCM token first.
        let token = null;
        if (Platform.OS === "ios") {
            token = (await tryExpoToken()) || (await tryNativeToken());
        } else {
            token = (await tryNativeToken()) || (await tryExpoToken());
        }

        if (token) {
            await AsyncStorage.setItem(EMPLOYEE_PUSH_TOKEN_KEY, token);
            return token;
        }

        return null;
    } catch (err) {
        console.log("[Push] Error getting employee push token:", err?.message || err);
        return null;
    }
};

const isTransientSocketError = (err) => {
    const msg = String(err?.message || err || "").toLowerCase();
    return (
        msg.includes("connection reset") ||
        msg.includes("socketexception") ||
        msg.includes("econnreset") ||
        msg.includes("broken pipe") ||
        msg.includes("network request failed")
    );
};

/**
 * Persist a push token on the backend for the authenticated employee session.
 */
const persistEmployeePushToken = async (
    authToken,
    pushToken,
    { force = false } = {}
) => {
    const cleanAuthToken = typeof authToken === "string" ? authToken.trim() : "";
    const cleanPushToken = typeof pushToken === "string" ? pushToken.trim() : "";
    const backendUrl = getBackendUrl();
    if (!cleanAuthToken || !cleanPushToken || !backendUrl) return null;

    const sessionKey = `${cleanAuthToken}:${cleanPushToken}`;
    if (!force && lastRegisteredSessionKey === sessionKey) {
        return cleanPushToken;
    }

    const url = `${backendUrl}/Employee/General/save-fcm-token`;
    const requestInit = {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-user": "employee",
            Authorization: `Bearer ${cleanAuthToken}`,
        },
        body: JSON.stringify({
            fcmToken: cleanPushToken,
            device: `${Platform.OS === "ios" ? "iOS" : "Android"} Employee App`,
        }),
    };

    let response = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            response = await fetch(url, requestInit);
            break;
        } catch (err) {
            if (attempt === 0 && isTransientSocketError(err)) {
                await new Promise((resolve) => setTimeout(resolve, 350));
                continue;
            }
            throw err;
        }
    }

    if (response?.ok) {
        lastRegisteredSessionKey = sessionKey;
        await AsyncStorage.setItem(EMPLOYEE_PUSH_TOKEN_KEY, cleanPushToken);
        return cleanPushToken;
    }

    console.log("[Push] Failed to persist employee push token:", response?.status);
    return null;
};

/**
 * Record an already-persisted login push token to skip duplicate registration calls.
 */
export const markEmployeePushTokenRegistered = async (authToken, pushToken) => {
    const cleanAuthToken = typeof authToken === "string" ? authToken.trim() : "";
    const cleanPushToken = typeof pushToken === "string" ? pushToken.trim() : "";
    if (!cleanAuthToken || !cleanPushToken) return;
    lastRegisteredSessionKey = `${cleanAuthToken}:${cleanPushToken}`;
    try {
        await AsyncStorage.setItem(EMPLOYEE_PUSH_TOKEN_KEY, cleanPushToken);
    } catch (err) {
        console.log("[Push] Error caching employee push token:", err?.message || err);
    }
};

/**
 * Obtain current push token (if possible) and register it against the logged-in employee.
 *
 * @param {string} [explicitAuthToken]
 * @param {object} [options]
 * @param {boolean} [options.requestPermission=true]
 * @param {boolean} [options.force=false]
 * @returns {Promise<string|null>}
 */
export const registerEmployeePushToken = async (
    explicitAuthToken,
    { requestPermission = true, force = false } = {}
) => {
    if (warnIfAndroidExpoGo()) {
        return null;
    }

    const authToken =
        explicitAuthToken || (await getEmployeeToken());
    const backendUrl = getBackendUrl();
    if (!authToken || !backendUrl) return null;

    if (registerInFlight && !force && registerInFlightToken === authToken) {
        return registerInFlight;
    }

    registerInFlightToken = authToken;
    let currentPromise;
    currentPromise = (async () => {
        try {
            const pushToken = await getEmployeePushToken({ requestPermission });
            if (!pushToken) return null;

            return await persistEmployeePushToken(authToken, pushToken, { force });
        } catch (err) {
            console.log("[Push] Error registering employee push token:", err?.message || err);
            return null;
        } finally {
            if (registerInFlight === currentPromise) {
                registerInFlight = null;
                registerInFlightToken = null;
            }
        }
    })();

    registerInFlight = currentPromise;
    return currentPromise;
};

export const resetEmployeePushTokenCache = async () => {
    lastRegisteredSessionKey = null;
    registerInFlightToken = null;
    try {
        await AsyncStorage.removeItem(EMPLOYEE_PUSH_TOKEN_KEY);
    } catch (err) {
        console.log("[Push] Error resetting push token cache:", err?.message || err);
    }
};

async function handleIncomingNotification(notification) {
    const content = notification?.request?.content || {};
    const data = content?.data || {};
    const title = content?.title || data?.title || "";
    const message = content?.body || data?.body || "";

    try {
        await addPushPreviewNotification({
            id: data?.notificationId ? String(data.notificationId) : "",
            title,
            message,
            type: data?.type || data?.cancelScope || "general",
            data,
            url: data?.url || "",
        });
        void loadNotificationState({ forceRefresh: true });
    } catch (err) {
        console.log("[Push] Failed updating/refreshing employee notifications:", err?.message || err);
    }

    if (global?.eventEmitter) {
        try {
            global.eventEmitter.emit("employeePushReceived", {
                title,
                message,
                data,
            });
        } catch {
            // Ignore emitter errors
        }
    }

    if (data?.type === "WAITER_CALL") {
        try {
            DeviceEventEmitter.emit("WAITER_CALL_ALERT", data);
        } catch {
            // Ignore emitter errors
        }
    }

    return data;
}

/**
 * Subscribe to foreground notifications and notification taps.
 * Returns a cleanup callback.
 *
 * @param {object} navRef - React Navigation container ref
 * @param {(key: string) => string} [getTranslation]
 * @returns {() => void}
 */
const setupEmployeeAppNotificationListeners = (
    navRef,
    getTranslation = (k) => k
) => {
    const navigateFromData = async (data = {}) => {
        if (!navRef?.isReady?.()) return;
        try {
            const token = await getEmployeeToken();
            if (!token) return;
            const employeeRole = await AsyncStorage.getItem("employeerole");
            const target = getNavigationTargetForNotification(
                { type: data?.type || "", data },
                employeeRole,
                getTranslation
            );
            if (target?.screen) {
                navRef.navigate(target.screen, target.params);
            } else {
                navRef.navigate("Notifications");
            }
        } catch (navErr) {
            console.log("[Push] Navigation from notification failed:", navErr?.message || navErr);
        }
    };

    const receivedSub = Notifications.addNotificationReceivedListener(
        (notification) => {
            void handleIncomingNotification(notification);
        }
    );

    const responseSub = Notifications.addNotificationResponseReceivedListener(
        (response) => {
            const data = response?.notification?.request?.content?.data || {};
            if (data?.notificationId) {
                void markAsRead(String(data.notificationId));
            }
            void loadNotificationState({ forceRefresh: true });
            void navigateFromData(data);
        }
    );

    // Handle cold-start notification tap if app was launched from a notification
    Notifications.getLastNotificationResponseAsync()
        .then((lastResponse) => {
            if (!lastResponse) return;
            const data = lastResponse?.notification?.request?.content?.data || {};
            if (data?.notificationId) {
                void markAsRead(String(data.notificationId));
            }
            void loadNotificationState({ forceRefresh: true });
            setTimeout(() => {
                void navigateFromData(data);
            }, 400);
        })
        .catch(() => {});

    return () => {
        receivedSub?.remove?.();
        responseSub?.remove?.();
    };
};

export const EmployeePushInitializer = () => {
    const { getTranslation } = useTranslation();

    useEffect(() => {
        const cleanup = setupEmployeeAppNotificationListeners(
            navigationRef,
            getTranslation
        );
        const syncToken = ({ requestPermission = false } = {}) => {
            getEmployeeToken()
                .then((token) => {
                    if (token) {
                        void loadNotificationState();
                        return registerEmployeePushToken(token, { requestPermission });
                    }
                    return null;
                })
                .catch(() => {});
        };

        syncToken({ requestPermission: true });

        let pushTokenSub = null;
        if (!isAndroidExpoGo()) {
            try {
                pushTokenSub = Notifications.addPushTokenListener(() => {
                    getEmployeeToken()
                        .then((authToken) => {
                            if (authToken) {
                                return registerEmployeePushToken(authToken, {
                                    requestPermission: false,
                                    force: true,
                                });
                            }
                            return null;
                        })
                        .catch(() => {});
                });
            } catch (listenerErr) {
                console.log(
                    "[Push] Push token listener unavailable:",
                    listenerErr?.message || listenerErr
                );
            }
        }

        const appStateSub = AppState.addEventListener("change", (nextState) => {
            if (nextState === "active") {
                syncToken({ requestPermission: false });
            }
        });

        return () => {
            cleanup?.();
            pushTokenSub?.remove?.();
            appStateSub?.remove?.();
        };
    }, [getTranslation]);

    return null;
};

