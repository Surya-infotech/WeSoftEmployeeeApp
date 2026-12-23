import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Canonical AsyncStorage keys written at SignIn:
 * - 'employeeid': Mongo _id of the Employee document
 * - 'employeeId': Numeric employeeid (e.g. 12) used by Chef/KDS and Shift endpoints
 */
const EMPLOYEE_STORAGE_KEYS = {
  MONGO_ID: 'employeeid',
  NUMERIC_ID: 'employeeId',
};

export const getStoredEmployeeNumericId = async () =>
  (await AsyncStorage.getItem(EMPLOYEE_STORAGE_KEYS.NUMERIC_ID)) ||
  (await AsyncStorage.getItem(EMPLOYEE_STORAGE_KEYS.MONGO_ID)) ||
  null;

export const getAnyStoredEmployeeId = async () =>
  (await AsyncStorage.getItem(EMPLOYEE_STORAGE_KEYS.MONGO_ID)) ||
  (await AsyncStorage.getItem(EMPLOYEE_STORAGE_KEYS.NUMERIC_ID)) ||
  (await AsyncStorage.getItem('employeeID')) ||
  null;
