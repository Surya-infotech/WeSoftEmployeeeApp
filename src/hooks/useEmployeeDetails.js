import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import Constants from "expo-constants";
import { showToast } from '../Components/Custom/Toast';
import { useTranslation } from '../context/translation';
import { registerLogoutCacheClearer } from '../utils/employeeAuthSession';

let cachedEmployeeDetails = null;
registerLogoutCacheClearer(() => {
  cachedEmployeeDetails = null;
});

const useEmployeeDetails = () => {
  const { getTranslation } = useTranslation();
  const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
  const [ownerId, setOwnerId] = useState(cachedEmployeeDetails?.ownerid ?? null);
  const [owner_id, setOwner_id] = useState(cachedEmployeeDetails?.owner_id ?? null);
  const [branchId, setBranchId] = useState(cachedEmployeeDetails?.branchid ?? null);
  const [selectedBusinessName, setSelectedBusinessName] = useState(cachedEmployeeDetails?.businessname ?? null);
  const [selectedBranchName, setSelectedBranchName] = useState(cachedEmployeeDetails?.branchname ?? null);
  const [permissions, setPermissions] = useState(cachedEmployeeDetails?.permissions ?? {});
  const [hasAiAccess, setHasAiAccess] = useState(Boolean(cachedEmployeeDetails?.aiAssistantEnabled));
  const [loadingEmployeeDetails, setLoadingEmployeeDetails] = useState(!cachedEmployeeDetails);

  useEffect(() => {
    let isMounted = true;
    if (!cachedEmployeeDetails) {
      AsyncStorage.multiGet([
        'ownerid',
        'owner_id',
        'selectedBranchid',
        'selectedBusinessName',
        'selectedBranchName',
        'employeeID',
        'employeePermissions',
        'selectedBranchAiEnabled',
      ]).then((pairs) => {
        if (!isMounted) return;
        const map = Object.fromEntries(pairs);
        let parsedPerms;
        try {
          parsedPerms = map.employeePermissions ? JSON.parse(map.employeePermissions) : {};
        } catch {
          parsedPerms = {};
        }
        const cachedAi = map.selectedBranchAiEnabled === 'true';
        if (map.ownerid && map.selectedBranchid) {
          const cached = {
            ownerid: map.ownerid,
            owner_id: map.owner_id || null,
            branchid: map.selectedBranchid,
            businessname: map.selectedBusinessName || null,
            branchname: map.selectedBranchName || null,
            employeeid: map.employeeID || null,
            permissions: parsedPerms,
            aiAssistantEnabled: cachedAi,
          };
          cachedEmployeeDetails = cached;
          setOwnerId(cached.ownerid);
          setOwner_id(cached.owner_id);
          setBranchId(cached.branchid);
          setSelectedBusinessName(cached.businessname);
          setSelectedBranchName(cached.branchname);
          setPermissions(parsedPerms);
          setHasAiAccess(cachedAi);
          setLoadingEmployeeDetails(false);
        } else {
          setHasAiAccess(cachedAi);
          if (Object.keys(parsedPerms).length > 0) {
            setPermissions(parsedPerms);
          }
        }
      }).catch(() => { });
    }
    return () => { isMounted = false; };
  }, []);

  const fetchEmployeeDetails = useCallback(async () => {
    try {
      const employeeid = await AsyncStorage.getItem("employeeid");
      const response = await fetch(`${BACKEND_URL}/Employee/Home/GetEmployeeDetails/${employeeid}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json', 'x-user': 'employee' },
      });

      const data = await response.json();
      if (response.ok) {
        const isCouponEnabled = data?.couponEnabled === true || data?.modules?.coupon === true;
        const isRewardsEnabled = data?.rewardsEnabled === true || data?.modules?.rewards === true;
        const isGiftCardsEnabled =
          data?.giftCardsEnabled !== undefined
            ? Boolean(data.giftCardsEnabled)
            : data?.modules?.giftcards === true;
        const isCashbackEnabled = data?.cashbackEnabled === true || data?.modules?.cashback === true;
        const isHrmsEnabled = data?.hrmsEnabled === true || data?.modules?.hrms === true;
        const isAiEnabled = data?.modules?.aiassistant === true;
        const employeePerms = data?.permissions && typeof data.permissions === 'object' ? data.permissions : {};
        cachedEmployeeDetails = {
          ownerid: data.ownerid,
          owner_id: data.owner_id || null,
          branchid: data.branchid,
          role: data.role,
          businessname: data.businessname,
          branchname: data.branchname,
          employeeid: data.employeeid,
          permissions: employeePerms,
          couponEnabled: isCouponEnabled,
          rewardsEnabled: isRewardsEnabled,
          giftCardsEnabled: isGiftCardsEnabled,
          cashbackEnabled: isCashbackEnabled,
          hrmsEnabled: isHrmsEnabled,
          aiAssistantEnabled: isAiEnabled,
        };

        setOwnerId(data.ownerid);
        setOwner_id(data.owner_id || null);
        setBranchId(data.branchid);
        setSelectedBusinessName(data.businessname);
        setSelectedBranchName(data.branchname);
        setPermissions(employeePerms);
        setHasAiAccess(isAiEnabled);
        setLoadingEmployeeDetails(false);

        // Store in AsyncStorage using multiSet
        await AsyncStorage.multiSet([
          ['employeerole', (data.role || '').toString()],
          ['ownerid', (data.ownerid || '').toString()],
          ['owner_id', (data.owner_id || '').toString()],
          ['employeeID', (data.employeeid || '').toString()],
          ['selectedBranchid', (data.branchid || '').toString()],
          ['selectedBusinessName', (data.businessname || '').toString()],
          ['selectedBranchName', (data.branchname || '').toString()],
          ['employeePermissions', JSON.stringify(employeePerms)],
          ['selectedBranchCouponEnabled', isCouponEnabled ? 'true' : 'false'],
          ['selectedBranchRewardsEnabled', isRewardsEnabled ? 'true' : 'false'],
          ['selectedBranchGiftCardsEnabled', isGiftCardsEnabled ? 'true' : 'false'],
          ['selectedBranchCashbackEnabled', isCashbackEnabled ? 'true' : 'false'],
          ['selectedBranchHrmsEnabled', isHrmsEnabled ? 'true' : 'false'],
          ['selectedBranchAiEnabled', isAiEnabled ? 'true' : 'false'],
        ]);

        return {
          success: true,
          data: {
            ownerid: data.ownerid,
            owner_id: data.owner_id || null,
            branchid: data.branchid,
            role: data.role,
            businessname: data.businessname,
            branchname: data.branchname,
            employeeid: data.employeeid,
            permissions: employeePerms,
            couponEnabled: isCouponEnabled,
            hrmsEnabled: isHrmsEnabled,
          }
        };
      } else {
        console.log('Error fetching employee details:', data);
        setLoadingEmployeeDetails(false);
        return {
          success: false,
          error: data
        };
      }
    } catch (error) {
      console.log('Failed to fetch employee details:', error);
      showToast('error', getTranslation('noCurrentJobFound'), getTranslation('noCurrentJobMessage'));
      setLoadingEmployeeDetails(false);
      return {
        success: false,
        error: error
      };
    }
  }, [BACKEND_URL, getTranslation]);

  return {
    // State
    ownerId,
    owner_id,
    branchId,
    selectedBusinessName,
    selectedBranchName,
    permissions,
    hasAiAccess,
    loadingEmployeeDetails,

    // Functions
    fetchEmployeeDetails,

    // Setters
    setLoadingEmployeeDetails,
  };
};

export default useEmployeeDetails;