import { useNavigation } from "@react-navigation/native";
import { useLayoutEffect } from "react";
import { StyleSheet, View } from "react-native";
import OrderList_Cashier from "../../../Components/Cashier/Order/OrderList";
import { useTranslation } from "../../../context/translation";
import theme from "../../../styles/theme";

const OrderScreen_Cashier = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: `${getTranslation("orders")}`,
            headerTitleStyle: { fontWeight: '700', fontSize: 20, },
            headerTitleAlign: "left",
        });
    }, [navigation]);

    return (
        <View style={styles.screenContainer}>
            <OrderList_Cashier />
        </View>
    );
};

const styles = StyleSheet.create({
    screenContainer: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
});

export default OrderScreen_Cashier;