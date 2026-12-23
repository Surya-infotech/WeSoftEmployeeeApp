export const getOrderStatusColor = (status) => {
    switch (status) {
        case 'Completed': return 'green';
        case 'Pending': return 'red';
        case 'Processing': return 'purple';
        case 'Confirmed': return 'blue';
        case 'Items Added': return 'teal';
        case 'Preparing': return '#FF9800';
        case 'Cancelled': return 'grey';
        case 'Driver Assigned': return '#9C27B0';
        case 'On the Way': return '#2196F3';
        case 'Delivered': return '#4CAF50';
        default: return 'orange';
    }
};

export const getOrderStatusIcon = (status) => {
    switch (status) {
        case 'Completed': return 'check-circle';
        case 'Pending': return 'access-time';
        case 'Processing': return 'settings';
        case 'Cancelled': return 'cancel';
        case 'Items Added': return 'playlist-add';
        case 'Preparing': return 'soup-kitchen';
        case 'Driver Assigned': return 'assignment-ind';
        case 'On the Way': return 'delivery-dining';
        case 'Delivered': return 'check-circle';
        default: return 'access-time';
    }
};

export const getItemStatusColor = (status) => {
    switch (status) {
        case 'Completed': return 'green';
        case 'Pending': return '#F44336';
        case 'Assigned': return '#8A2BE2';
        case 'Preparing': return '#FFC107';
        case 'Ready to Serve': return '#4CAF50';
        case 'Cancelled': return '#E53935';
        default: return 'gray';
    }
};

export const getKotStatusColor = (status) => {
    switch (status) {
        case 'Open': return '#F44336';
        case 'Confirmed': return '#2196F3';
        case 'Running': return '#FFC107';
        case 'Ready to Serve': return '#4CAF50';
        case 'Completed': return 'green';
        default: return 'gray';
    }
};

export const getPaymentStatusColor = (status) => {
    switch (status) {
        case 'Paid': return 'green';
        case 'UnPaid': return 'red';
        case 'Refunded': return '#8B5CF6';
        case 'Void': return '#64748B';
        default: return '#555';
    }
};

export const getPaymentStatusIcon = (status) => {
    switch (status) {
        case 'Paid': return 'payments';
        case 'UnPaid': return 'payments';
        case 'Failed': return 'payments';
        case 'Refunded': return 'payments';
        case 'Void': return 'payments';
        default: return 'help';
    }
};

export const getOrderTypeIcon = (orderType) => {
    switch (orderType) {
        case 'Dine-in': return 'restaurant';
        case 'Pickup': return 'takeout-dining';
        case 'Delivery': return 'delivery-dining';
        case 'Takeaway': return 'shopping-bag';
        case 'Quick Order': return 'bolt';
        default: return 'restaurant';
    }
};

export const getOrderTypeBackgroundColor = (orderType) => {
    switch (orderType) {
        case 'Dine-in': return '#4A90E2';
        case 'Pickup': return '#FF9800';
        case 'Delivery': return '#4CAF50';
        case 'Takeaway': return '#9C27B0';
        case 'Quick Order': return '#8AB17D';
        default: return '#4A90E2';
    }
};