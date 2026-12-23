import { useNavigation } from "@react-navigation/native";
import { useLayoutEffect } from "react";
import { StyleSheet, View } from "react-native";
import OrderList from "../../../Components/Waiter/Order/OrderList";
import { useTranslation } from "../../../context/translation";

const OrderScreen = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: `${getTranslation("orders")}`,
            headerTitleStyle: { fontWeight: '700', fontSize: 20, },
        });
    }, [navigation]);

    return (
        <View style={styles.screenContainer}>
            <OrderList />
        </View>
    );
};

const styles = StyleSheet.create({
    screenContainer: {
        flex: 1,
        backgroundColor: '#f8f8f8',
    },
});

export default OrderScreen;