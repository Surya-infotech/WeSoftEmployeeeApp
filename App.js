import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import NetInfo from '@react-native-community/netinfo';
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { AppState, DeviceEventEmitter, Image, StatusBar, Text, View, StyleSheet } from 'react-native';
import { EventEmitter } from 'fbemitter';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppToast from "./src/Components/Custom/AppToast";
import ErrorBoundary from "./src/Components/Custom/ErrorBoundary";
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import EmployeeLogo from './assets/EmployeeLogo.png';
import OrderDetail_Cashier from "./src/Components/Cashier/Order/OrderDetails";
import NoInternetScreen from "./src/Components/General/NoInternetScreen";
import Notifications from "./src/Components/General/Notifications";
import ItemDetails from "./src/Components/Waiter/Home/ItemDetails";
import MenuList from "./src/Components/Waiter/Home/MenuItemList";
import QRScannerScreen from "./src/Components/Waiter/Home/QRScannerScreen";
import SearchScreen from "./src/Components/Waiter/Home/Search";
import JobHistory from "./src/Components/Profile/JobHistory/JobHistory";
import EditProfile from './src/Components/Profile/Profile/Profile';
import AboutUsScreen from "./src/Components/Profile/Setting/AboutUs";
import DateTimeSettings from "./src/Components/Profile/Setting/DateTimeSetting";
import DeleteAccount from "./src/Components/Profile/Setting/DeleteAccount";
import LanguageSettingsScreen from "./src/Components/Profile/Setting/Language";
import PrivacyPolicyScreen from "./src/Components/Profile/Setting/PrivacyPolicy";
import SettingsScreen from "./src/Components/Profile/Setting/Setting";
import CartScreen from "./src/Page/Waiter/Cart/CartScreen";
import CashierCartScreen from "./src/Page/Cashier/Cart/CashierCartScreen";
import CashierCheckoutScreen from "./src/Page/Cashier/Cart/CashierCheckoutScreen";
import CustomerSearchScreen from "./src/Page/Waiter/Cart/CustomerSearchScreen";
import CashierMenuScreen from "./src/Page/Cashier/Menu/CashierMenuScreen";
import OrderScreen_Cashier from "./src/Page/Cashier/Order/OrderScreen_cashier";
import Home from "./src/Page/HeadChef/Home/Home";
import Cheflist from "./src/Page/HeadChef/Kitchen/Cheflist";
import Kitchen_HeadChef from "./src/Page/HeadChef/Kitchen/Kitchen";
import Order_Chef from "./src/Page/HeadChef/Order/Order_Chef";
import HomeScreen from "./src/Page/Waiter/Home/HomeScreen";
import Order from "./src/Page/Waiter/Order/OrdersScreen";
import SignIn from "./src/Page/Partials/SignIn";
import Profile from "./src/Page/Profile/ProfileScreen";
import TimeClockScreen from "./src/Page/Profile/TimeClockScreen";
import MyScheduleScreen from "./src/Page/Profile/MyScheduleScreen";
import MyPayslipsScreen from "./src/Page/Profile/MyPayslipsScreen";
import StockCountListScreen from "./src/Page/Inventory/StockCountListScreen";
import StockCountScanScreen from "./src/Page/Inventory/StockCountScanScreen";
import { TranslationProvider, useTranslation } from "./src/context/translation";
import { ShiftProvider } from "./src/context/ShiftContext";
import CashierShiftModalHost from "./src/Components/Cashier/Shift";
import CartPreviewScreen from "./src/Components/Waiter/Cart/CartPreviewScreen";
import OrderDetail from "./src/Components/Custom/Order/OrderDetails";
import { showToast } from "./src/Components/Custom/Toast";
import Home_Chef from "./src/Page/Chef/Home/Home";
import Home_Cashier from "./src/Page/Cashier/Home/Home";
import Home_Host from "./src/Page/Host/Home/Home";
import Reservations_Host from "./src/Page/Host/Reservations/Reservations";
import AddReservationScreen from "./src/Page/Host/Reservations/AddReservationScreen";
import ReservationDetails from "./src/Page/Host/Reservations/ReservationDetails";
import Home_DeliveryDriver from "./src/Page/DeliveryDriver/Home/Home";
import OrderScreen_DeliveryDriver from "./src/Page/DeliveryDriver/Order/OrderScreen_DeliveryDriver";
import { EmployeePushInitializer, navigationRef } from "./src/utils/pushNotifications";
import {
  flushPendingLogoutNavigation,
  installGlobalEmployeeAuthInterceptor,
  validateEmployeeSessionOrLogout,
} from "./src/utils/employeeAuthSession";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const workspaceLoadingStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
  },
  logo: {
    width: 180,
    height: 180,
  },
  title: {
    marginTop: 24,
    fontSize: 24,
    fontWeight: 'bold',
    color: '#6200EA',
    textAlign: 'center',
  },
  rootView: {
    flex: 1,
  },
  cartBadge: {
    position: 'absolute',
    right: -10,
    top: -8,
    backgroundColor: '#6200EA',
    borderRadius: 10,
    width: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cartBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
});

const ToastWrapper = () => <AppToast />;

// Ensure global eventEmitter exists at root
if (!global.eventEmitter) {
  global.eventEmitter = new EventEmitter();
}

installGlobalEmployeeAuthInterceptor();

const getCommonTabOptions = (iconName) => ({ color, size }) => (
  <MaterialIcons name={iconName} size={size} color={color} />
);

const BottomTabNavigator = () => {
  const [cartItemCount, setCartItemCount] = useState(0);
  const [employeeRole, setEmployeeRole] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const { getTranslation } = useTranslation();

  const updateCartCount = useCallback(async () => {
    try {
      const cartData = await AsyncStorage.getItem('cart');
      const cart = cartData ? JSON.parse(cartData) : [];
      setCartItemCount(Array.isArray(cart) ? cart.length : 0);
    } catch (error) {
      console.log("Error updating cart count:", error);
      setCartItemCount(0);
    }
  }, []);

  useEffect(() => {
    const loadAppData = async () => {
      try {
        const storedEmployeeRole = await AsyncStorage.getItem('employeerole');

        if (storedEmployeeRole) {
          setEmployeeRole(storedEmployeeRole);
        }

        await updateCartCount();
      } catch (error) {
        console.log("Error loading app data:", error);
        showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
      } finally {
        setIsLoading(false);
      }
    };

    loadAppData();

    let unsubscribeEmitter;
    if (global.eventEmitter && typeof global.eventEmitter.addListener === 'function') {
      unsubscribeEmitter = global.eventEmitter.addListener('cartUpdated', updateCartCount);
    }

    const deviceEmitterSub = DeviceEventEmitter.addListener('cartUpdated', updateCartCount);

    return () => {
      if (unsubscribeEmitter && typeof unsubscribeEmitter.remove === 'function') {
        unsubscribeEmitter.remove();
      }
      if (deviceEmitterSub && typeof deviceEmitterSub.remove === 'function') {
        deviceEmitterSub.remove();
      }
    };
  }, [updateCartCount]);

  const renderTabsForRole = (role) => {
    const cartScreenOptions = {
      headerShown: true,
      tabBarIcon: ({ color, size }) => (
        <View>
          <MaterialIcons name="restaurant-menu" size={size} color={color} />
          {cartItemCount > 0 && (
            <View style={workspaceLoadingStyles.cartBadge}>
              <Text style={workspaceLoadingStyles.cartBadgeText}>
                {cartItemCount}
              </Text>
            </View>
          )}
        </View>
      ),
    };

    const WaiterCartTab = (
      <Tab.Screen
        key="CartTabWaiter"
        name={getTranslation("cart")}
        component={CartScreen}
        options={cartScreenOptions}
      />
    );

    const CashierCartTab = (
      <Tab.Screen
        key="CartTabCashier"
        name={getTranslation("cart")}
        component={CashierCartScreen}
        options={cartScreenOptions}
      />
    );

    const CommonOrdersTab = (
      <Tab.Screen
        key="OrdersTab"
        name={getTranslation("orders")}
        component={Order}
        options={{ headerShown: true, tabBarIcon: ({ color, size }) => <MaterialIcons name="note-alt" size={size} color={color} /> }}
      />
    );

    const CommonProfileTab = (
      <Tab.Screen
        key="ProfileTab"
        name={getTranslation("profile")}
        component={Profile}
        options={{ headerShown: true, tabBarIcon: ({ color, size }) => <MaterialIcons name="person" size={size} color={color} />, }}
      />
    );

    switch (role) {
      case "Head Chef":
        return (<>
          <Tab.Screen
            name={getTranslation("home")}
            component={Home}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("home-filled") }}
          />
          <Tab.Screen
            name={getTranslation("kitchen")}
            component={Kitchen_HeadChef}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("dinner-dining") }}
          />
          <Tab.Screen
            name={getTranslation("myaasignments")}
            component={Order_Chef}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("assignment") }}
          />
          {CommonProfileTab}
        </>);
      case "Waiter":
        return (<>
          <Tab.Screen
            name={getTranslation("home")}
            component={HomeScreen}
            options={{ headerShown: true, tabBarIcon: ({ color, size }) => <MaterialIcons name="home-filled" size={size} color={color} /> }}
          />
          {WaiterCartTab}
          {CommonOrdersTab}
          {CommonProfileTab}
        </>);
      case "Chef":
        return (<>
          <Tab.Screen
            name={getTranslation("home")}
            component={Home_Chef}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("home-filled") }}
          />
          <Tab.Screen
            name={getTranslation("myaasignments")}
            component={Order_Chef}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("assignment") }}
          />
          {CommonProfileTab}
        </>);
      case "Cashier":
        return (<>
          <Tab.Screen
            name={getTranslation("home")}
            component={Home_Cashier}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("home-filled") }}
          />
          <Tab.Screen
            name={getTranslation("menus")}
            component={CashierMenuScreen}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("menu-book") }}
          />
          {CashierCartTab}
          <Tab.Screen
            name={getTranslation("orders")}
            component={OrderScreen_Cashier}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("note-alt") }}
          />
          {CommonProfileTab}
        </>);
      case "Host":
        return (<>
          <Tab.Screen
            name={getTranslation("home")}
            component={Home_Host}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("home-filled") }}
          />
          <Tab.Screen
            name={getTranslation("Reservations")}
            component={Reservations_Host}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("table-bar") }}
          />
          {CommonProfileTab}
        </>);
      case "Delivery Driver":
        return (<>
          <Tab.Screen
            name={getTranslation("home")}
            component={Home_DeliveryDriver}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("home-filled") }}
          />
          <Tab.Screen
            name={getTranslation("deliveryorders")}
            component={OrderScreen_DeliveryDriver}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("delivery-dining") }}
          />
          {CommonProfileTab}
        </>);
      default:
        return (<>
          <Tab.Screen
            name={getTranslation("home")}
            component={HomeScreen}
            options={{ headerShown: true, tabBarIcon: getCommonTabOptions("home") }}
          />
          {WaiterCartTab}
          {CommonOrdersTab}
          {CommonProfileTab}
        </>);
    }
  };

  if (isLoading) {
    return (
      <View style={workspaceLoadingStyles.container}>
        <Image source={EmployeeLogo} style={workspaceLoadingStyles.logo} resizeMode="contain" />
        <Text style={workspaceLoadingStyles.title}>{String(Constants.expoConfig?.name ?? "").trim()}</Text>
        <Text style={workspaceLoadingStyles.subtitle}>{getTranslation("loadingyourworkspace")}</Text>
      </View>
    );
  }

  return (
    <Tab.Navigator
      screenOptions={{ tabBarActiveTintColor: "#6200EA" }}
      screenListeners={{
        focus: () => {
          updateCartCount();
        },
      }}
    >
      {renderTabsForRole(employeeRole)}
    </Tab.Navigator>
  );
};

const App = () => {
  const [initialRoute, setInitialRoute] = useState(null);
  const [isConnected, setIsConnected] = useState(true);

  useEffect(() => {
    const checkIfFirstLaunch = async () => {
      try {
        const isValidSession = await validateEmployeeSessionOrLogout();
        setInitialRoute(isValidSession ? "MainApp" : "SignIn");
      } catch (error) {
        console.log("Error checking AsyncStorage:", error);
        setInitialRoute("SignIn");
      }
    };

    checkIfFirstLaunch();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void validateEmployeeSessionOrLogout();
      }
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected);
    });

    return () => unsubscribe();
  }, []);

  const handleRetry = async () => {
    const netInfo = await NetInfo.fetch();
    setIsConnected(netInfo.isConnected);
  };

  return (
    <TranslationProvider>
      <ErrorBoundary>
        <GestureHandlerRootView style={workspaceLoadingStyles.rootView}>
          {initialRoute === null ? (
            <View style={workspaceLoadingStyles.container}>
              <Image source={EmployeeLogo} style={workspaceLoadingStyles.logo} resizeMode="contain" />
              <Text style={workspaceLoadingStyles.title}>{String(Constants.expoConfig?.name ?? "").trim()}</Text>
            </View>
          ) : !isConnected ? (
            <SafeAreaProvider>
              <NoInternetScreen onRetry={handleRetry} />
            </SafeAreaProvider>
          ) : (
            <ShiftProvider>
              <SafeAreaProvider>
                <StatusBar barStyle="dark-content" backgroundColor="#ffffff" translucent={false} />
                <EmployeePushInitializer />
                <NavigationContainer ref={navigationRef} onReady={flushPendingLogoutNavigation}>
                  <Stack.Navigator initialRouteName={initialRoute} screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="MainApp" component={BottomTabNavigator} />
                    <Stack.Screen name="SignIn" component={SignIn} />
                    <Stack.Screen name="EditProfile" component={EditProfile} options={{ headerShown: true }} />
                    <Stack.Screen name="JobHistory" component={JobHistory} options={{ headerShown: true }} />
                    <Stack.Screen name="TimeClock" component={TimeClockScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="MySchedule" component={MyScheduleScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="MyPayslips" component={MyPayslipsScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="StockCountList" component={StockCountListScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="StockCountScan" component={StockCountScanScreen} options={{ headerShown: true, freezeOnBlur: false }} />
                    <Stack.Screen name="MenuList" component={MenuList} options={{ headerShown: true }} />
                    <Stack.Screen name="Search" component={SearchScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="ItemDetails" component={ItemDetails} options={{ headerShown: true }} />
                    <Stack.Screen name="QRScanner" component={QRScannerScreen} options={{ headerShown: true, freezeOnBlur: false }} />
                    <Stack.Screen name="CartPreview" component={CartPreviewScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="OrderDetail" component={OrderDetail} options={{ headerShown: true }} />
                    <Stack.Screen name="Settings" component={SettingsScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="DeleteAccount" component={DeleteAccount} options={{ headerShown: true }} />
                    <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="AboutUs" component={AboutUsScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="DateTimeSettings" component={DateTimeSettings} options={{ headerShown: true }} />
                    <Stack.Screen name="Language" component={LanguageSettingsScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="Cheflist" component={Cheflist} options={{ headerShown: true }} />
                    <Stack.Screen name="OrderDetail_Cashier" component={OrderDetail_Cashier} options={{ headerShown: true }} />
                    <Stack.Screen name="ReservationDetails" component={ReservationDetails} options={{ headerShown: true }} />
                    <Stack.Screen name="AddReservation" component={AddReservationScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="CustomerSearch" component={CustomerSearchScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="CashierCheckout" component={CashierCheckoutScreen} options={{ headerShown: true }} />
                    <Stack.Screen name="Notifications" component={Notifications} options={{ headerShown: true }} />
                  </Stack.Navigator>
                  <ToastWrapper />
                  <CashierShiftModalHost />
                </NavigationContainer>
              </SafeAreaProvider>
            </ShiftProvider>
          )}
        </GestureHandlerRootView>
      </ErrorBoundary>
    </TranslationProvider>
  );
};

export default App;