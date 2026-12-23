import { useNavigation } from '@react-navigation/native';
import { useLayoutEffect } from 'react';
import {
    Linking,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';

const PrivacyPolicyScreen = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('privacypolicy'),
            headerTitleStyle: { fontWeight: '700', fontSize: 20 },
            headerTitleAlign: "left",
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const handleEmailPress = () => {
        Linking.openURL('mailto:info@savoryops.com').catch((err) =>
            console.log('Error opening mail:', err)
        );
    };

    const handleWebsitePress = () => {
        Linking.openURL('https://savoryops.com').catch((err) =>
            console.log('Error opening url:', err)
        );
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.contentContainer}
                showsVerticalScrollIndicator={false}
            >
                {/* Header Banner */}
                <View style={styles.headerCard}>
                    <View style={styles.headerBadge}>
                        <MaterialIcons name="verified-user" size={15} color="#047857" />
                        <Text style={styles.headerBadgeText}>
                            Employee App Data Protection & Privacy Compliance
                        </Text>
                    </View>

                    <Text style={styles.headerTitle}>
                        Privacy <Text style={styles.highlightText}>Policy</Text>
                    </Text>

                    <Text style={styles.headerSubtitle}>
                        SavoryOps is committed to uncompromising transparency, robust multi-tenant data isolation,
                        secure passwordless authentication, and protecting staff and operational privacy across our restaurant employee and operations mobile application.
                    </Text>

                    <View style={styles.metaRow}>
                        <View style={styles.metaPill}>
                            <Text style={styles.metaLabel}>Effective Date: </Text>
                            <Text style={styles.metaValue}>March 1, 2026</Text>
                        </View>
                        <View style={styles.metaPill}>
                            <Text style={styles.metaLabel}>Version: </Text>
                            <Text style={styles.metaValue}>2.4.0 (Employee App)</Text>
                        </View>
                        <View style={styles.metaPill}>
                            <Text style={styles.metaLabel}>Compliance: </Text>
                            <Text style={styles.metaValue}>Global DPDP, GDPR, CCPA/CPRA</Text>
                        </View>
                        <View style={styles.metaPill}>
                            <Text style={styles.metaLabel}>Hosting: </Text>
                            <Text style={styles.metaValue}>Amazon Web Services (AWS)</Text>
                        </View>
                    </View>
                </View>

                {/* Section 1 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="badge" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>1. Application Scope & Overview</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        This Privacy Policy governs the collection, processing, storage, and protection of data within the{' '}
                        <Text style={styles.boldText}>SavoryOps Employee App</Text> (&ldquo;EmployeeApp&rdquo;) operated by SavoryOps Technologies (&ldquo;SavoryOps&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;) and accessible at{' '}
                        <Text style={styles.linkText} onPress={handleWebsitePress}>https://savoryops.com</Text>.
                    </Text>

                    <Text style={styles.paragraph}>
                        Our EmployeeApp empowers restaurant staff—including Waiters, Cashiers, Chefs, Head Chefs, Hosts, and Delivery Drivers—to manage tableside orders, track kitchen tickets, reconcile cash drawers, coordinate shifts, and manage guest seatings efficiently.
                    </Text>

                    <View style={styles.gridContainer}>
                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagGreenBg]}>
                                    <Text style={[styles.cardTagText, styles.tagGreenText]}>Service & POS</Text>
                                </View>
                                <Text style={styles.cardTitle}>Tableside & Counter Operations</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Handheld table ordering for waitstaff, quick order placement, split bill calculations, item modifier configuration, and cashier payment processing.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagBlueBg]}>
                                    <Text style={[styles.cardTagText, styles.tagBlueText]}>Kitchen & KDS</Text>
                                </View>
                                <Text style={styles.cardTitle}>Kitchen Order Ticket (KOT) Routing</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Real-time digital KOT dispatch to kitchen stations, status updates (Preparing, Ready to Serve), recall management, and bump bar workflows.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagAmberBg]}>
                                    <Text style={[styles.cardTagText, styles.tagAmberText]}>Staff Shifts</Text>
                                </View>
                                <Text style={styles.cardTitle}>Shift & Drawer Float Management</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Secure PIN clock-in/out tracking, opening cash float recording, closing cash drawer balance reconciliation, and shift activity logs.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 2 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="gavel" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>2. Data Protection Roles</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        Under statutory data protection frameworks (including the Digital Personal Data Protection Act (DPDP), GDPR, and CCPA/CPRA):
                    </Text>

                    <View style={styles.subsectionCard}>
                        <View style={styles.subHeaderRow}>
                            <Text style={styles.subsectionTitle}>A. SavoryOps as Data Controller</Text>
                            <View style={[styles.cardTag, styles.tagBlueBg]}>
                                <Text style={[styles.cardTagText, styles.tagBlueText]}>Staff Profile</Text>
                            </View>
                        </View>
                        <Text style={styles.subText}>
                            We act as a Data Controller for personal data you provide directly to create and manage your employee login profile, phone authentication, app preferences, and support inquiries.
                        </Text>
                    </View>

                    <View style={[styles.subsectionCard, styles.cardTopSpacer]}>
                        <View style={styles.subHeaderRow}>
                            <Text style={styles.subsectionTitle}>B. Restaurant Employer as Data Controller</Text>
                            <View style={[styles.cardTag, styles.tagGreenBg]}>
                                <Text style={[styles.cardTagText, styles.tagGreenText]}>Employer Operations</Text>
                            </View>
                        </View>
                        <Text style={styles.subText}>
                            The restaurant business employing you is the primary Data Controller for shifts, assigned operational roles, customer orders, cash drawers, and operational logs. SavoryOps processes this operational data on behalf of your employer.
                        </Text>
                    </View>
                </View>

                {/* Section 3 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="storage" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>3. Categories of Information We Collect</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        We practice strict data minimization and only collect information required to operate the employee app and support restaurant workflows:
                    </Text>

                    <View style={styles.subsectionCard}>
                        <Text style={styles.subsectionTitle}>Staff & Operational Data</Text>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Personnel Identifiers: </Text>First name, last name, phone number used for passwordless OTP verification, and assigned role (e.g. Waiter, Cashier, Chef, Host).
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Visual Profile Avatar: </Text>Optional profile picture uploaded strictly with your permission and stored securely on private AWS S3 buckets.
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Shift & Attendance Data: </Text>PIN-code clock-in/out timestamps, shift duration logs, opening cash float, and closing cash balance reconciliation.
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Operational Audit Trails: </Text>Tableside order creation logs, KOT bump bar completion times, item cancellations, bill split actions, and authorized supervisor overrides.
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Technical Telemetry: </Text>Device model, OS version, app version, and network latency metrics necessary for real-time WebSocket order sync.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 4 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="security" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>4. Mobile Device Runtime Permissions</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        Our app requests only the permissions necessary for core restaurant operations, strictly with your explicit consent:
                    </Text>

                    <View style={styles.permissionCard}>
                        <View style={styles.permissionHeader}>
                            <MaterialIcons name="camera-alt" size={22} color="#10B981" />
                            <View style={styles.permissionTitleWrap}>
                                <Text style={styles.permissionTitle}>Camera</Text>
                                <Text style={styles.permissionTarget}>Table QR Code Scanning &amp; Terminal Pairing</Text>
                            </View>
                        </View>
                        <Text style={styles.permissionDesc}>
                            <Text style={styles.boldText}>Purpose: </Text>Scans table QR codes to quickly associate orders with physical tables or link devices.
                        </Text>
                        <Text style={styles.permissionData}>
                            <Text style={styles.boldText}>Data Handling: </Text>Processed locally in real-time. No images, videos, or camera feeds are ever recorded, saved, or uploaded.
                        </Text>
                    </View>

                    <View style={styles.permissionCard}>
                        <View style={styles.permissionHeader}>
                            <MaterialIcons name="photo-library" size={22} color="#3B82F6" />
                            <View style={styles.permissionTitleWrap}>
                                <Text style={styles.permissionTitle}>Photo Library / Gallery</Text>
                                <Text style={styles.permissionTarget}>Profile Avatar Upload (Optional)</Text>
                            </View>
                        </View>
                        <Text style={styles.permissionDesc}>
                            <Text style={styles.boldText}>Purpose: </Text>Allows staff members to choose an optional avatar image for their profile.
                        </Text>
                        <Text style={styles.permissionData}>
                            <Text style={styles.boldText}>Data Handling: </Text>Access is strictly limited to the single image you pick. Uploaded to private AWS S3 storage and removable at any time.
                        </Text>
                    </View>

                    <View style={styles.permissionCard}>
                        <View style={styles.permissionHeader}>
                            <MaterialIcons name="print" size={22} color="#F59E0B" />
                            <View style={styles.permissionTitleWrap}>
                                <Text style={styles.permissionTitle}>Local Network &amp; Bluetooth</Text>
                                <Text style={styles.permissionTarget}>Thermal Receipt Printers &amp; Bump Bars</Text>
                            </View>
                        </View>
                        <Text style={styles.permissionDesc}>
                            <Text style={styles.boldText}>Purpose: </Text>Direct local communication with thermal receipt printers (ESC/POS LAN/Wi-Fi/Bluetooth) and kitchen bump bars.
                        </Text>
                        <Text style={styles.permissionData}>
                            <Text style={styles.boldText}>Data Handling: </Text>Transmits raw thermal printing commands directly to local hardware over local area network (LAN). No data leaves the restaurant premises.
                        </Text>
                    </View>
                </View>

                {/* Section 5 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="smartphone" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>5. Passwordless Authentication & AWS SNS OTP</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        To eliminate password theft and credential compromises, SavoryOps uses a secure passwordless authentication system:
                    </Text>

                    <View style={styles.stepBox}>
                        <View style={styles.stepNumberBadge}>
                            <Text style={styles.stepNumberText}>1</Text>
                        </View>
                        <View style={styles.stepContent}>
                            <Text style={styles.stepTitle}>Verified Mobile Number</Text>
                            <Text style={styles.stepDesc}>
                                You sign in using your registered mobile phone number. No passwords are created, required, or stored.
                            </Text>
                        </View>
                    </View>

                    <View style={styles.stepBox}>
                        <View style={styles.stepNumberBadge}>
                            <Text style={styles.stepNumberText}>2</Text>
                        </View>
                        <View style={styles.stepContent}>
                            <Text style={styles.stepTitle}>Secure 6-Digit SMS OTP</Text>
                            <Text style={styles.stepDesc}>
                                An instant 6-digit verification code is generated and delivered securely via Amazon Web Services (AWS) Simple Notification Service (SNS).
                            </Text>
                        </View>
                    </View>

                    <View style={styles.stepBox}>
                        <View style={styles.stepNumberBadge}>
                            <Text style={styles.stepNumberText}>3</Text>
                        </View>
                        <View style={styles.stepContent}>
                            <Text style={styles.stepTitle}>Automatic Expiration & Rate Limits</Text>
                            <Text style={styles.stepDesc}>
                                Codes expire within 5 minutes, enforce a 60-second resend cooldown, and block brute-force attempts after 5 tries.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 6 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="verified-user" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>6. Purpose of Data Processing & Lawful Bases</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        We process operational data strictly under recognized lawful bases:
                    </Text>

                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Contractual Performance: </Text>Routing orders to kitchen display systems, managing tableside ordering, recording shift clock-ins, and generating customer receipts.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Legal Compliance: </Text>Generating statutory tax invoices and preserving fiscal records as mandated by commercial tax authorities.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Legitimate Interests: </Text>Maintaining POS security, preventing unauthorized cash drawer releases, and securing multi-tenant isolation.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Consent: </Text>Processing optional profile avatar images.
                        </Text>
                    </View>
                </View>

                {/* Section 7 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="sync" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>7. Real-Time Order Synchronization & WebSockets</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        SavoryOps utilizes encrypted WebSockets (WSS TLS 1.3) to deliver instantaneous live updates across restaurant terminals:
                    </Text>

                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            When an order is created, modified, or bumped in the kitchen, changes reflect immediately on waiter handhelds and POS screens (&lt;200ms latency).
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            WebSocket payloads carry strictly necessary operational identifiers and are encrypted in transit.
                        </Text>
                    </View>
                </View>

                {/* Section 8 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="receipt-long" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>8. Tax Invoicing & Fiscal Record Keeping</Text>
                    </View>

                    <View style={styles.alertBox}>
                        <MaterialIcons name="info-outline" size={22} color="#0284C7" />
                        <View style={styles.alertContent}>
                            <Text style={styles.alertTitle}>Tax Invoicing Records</Text>
                            <Text style={styles.alertText}>
                                Invoices generated through the app include the restaurant’s official Tax ID and itemized breakdown for statutory fiscal compliance.
                            </Text>
                        </View>
                    </View>

                    <Text style={styles.paragraph}>
                        <Text style={styles.boldText}>Record Retention: </Text>Applicable commercial tax laws require businesses to retain fiscal transaction invoices for statutory audit periods (typically 5 to 7 years). While personal profile data can be purged, historical financial transaction ledgers are retained in anonymized form to fulfill official tax audit requirements.
                    </Text>
                </View>

                {/* Section 9 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="dns" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>9. Cloud Infrastructure & Trusted Partners</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        We never sell, rent, or trade your personal or operational data. We partner only with enterprise cloud providers under strict Data Processing Agreements:
                    </Text>

                    <View style={styles.gridContainer}>
                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagOrangeBg]}>
                                    <Text style={[styles.cardTagText, styles.tagOrangeText]}>Cloud Host</Text>
                                </View>
                                <Text style={styles.cardTitle}>Amazon Web Services (AWS)</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                High-availability cloud infrastructure, encrypted S3 asset storage, and enterprise physical security certified under ISO 27001 and SOC 2.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagGreenBg]}>
                                    <Text style={[styles.cardTagText, styles.tagGreenText]}>SMS Delivery</Text>
                                </View>
                                <Text style={styles.cardTitle}>AWS SNS</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Secure delivery of 6-digit sign-in OTP codes with zero third-party marketing sharing.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagPurpleBg]}>
                                    <Text style={[styles.cardTagText, styles.tagPurpleText]}>Database</Text>
                                </View>
                                <Text style={styles.cardTitle}>Encrypted Cloud Database</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Encrypted document storage engine with continuous automated backup snapshots and multi-tenant data isolation.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 10 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="lock-outline" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>10. Security Controls & Data Protection</Text>
                    </View>

                    <View style={styles.subsectionCard}>
                        <Text style={styles.subsectionTitle}>End-to-End Encryption</Text>
                        <Text style={styles.subText}>
                            All data transmitted between the EmployeeApp and our cloud servers is encrypted using modern TLS 1.3 standards. All stored databases and asset volumes are encrypted at rest with AES-256.
                        </Text>
                    </View>

                    <View style={[styles.subsectionCard, styles.cardTopSpacer]}>
                        <Text style={styles.subsectionTitle}>Multi-Tenant Isolation & Role-Based Access (RBAC)</Text>
                        <Text style={styles.subText}>
                            Restaurant branch data is strictly partitioned. Employee permissions are governed by role-based access controls (Cashier, Waiter, Kitchen, Manager), ensuring employees can only access the data required for their operational tasks.
                        </Text>
                    </View>
                </View>

                {/* Section 11 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="delete-outline" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>11. Data Retention & Account Lifecycle</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        Staff profiles and records are managed in accordance with operational and legal requirements:
                    </Text>

                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Active Staff Accounts: </Text>Maintained during active employment or subscription with the restaurant tenant.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Profile Purge: </Text>Upon authorized account removal, personal profile details and S3 avatar photos are permanently deleted from active systems.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Encrypted Backups: </Text>Automated rolling backups expire purged records within 90 days.
                        </Text>
                    </View>
                </View>

                {/* Section 12 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="gavel" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>12. Your Global Privacy Rights</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        Under DPDP, GDPR, and CCPA/CPRA, you possess full privacy rights:
                    </Text>

                    <View style={styles.gridContainer}>
                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagGreenBg]}>
                                    <Text style={[styles.cardTagText, styles.tagGreenText]}>Access</Text>
                                </View>
                                <Text style={styles.cardTitle}>Right to Know & Access</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Request confirmation and an export of your personal information and profile records.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagBlueBg]}>
                                    <Text style={[styles.cardTagText, styles.tagBlueText]}>Correction</Text>
                                </View>
                                <Text style={styles.cardTitle}>Right to Rectification</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Update or correct your profile details anytime directly in the Edit Profile screen.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagRedBg]}>
                                    <Text style={[styles.cardTagText, styles.tagRedText]}>Erasure</Text>
                                </View>
                                <Text style={styles.cardTitle}>Right to Deletion</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Request removal of your personal staff profile and personal data from our systems.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, styles.tagAmberBg]}>
                                    <Text style={[styles.cardTagText, styles.tagAmberText]}>Portability</Text>
                                </View>
                                <Text style={styles.cardTitle}>Data Portability</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Request a structured export of your personal staff data by contacting our support team.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 13 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="mail-outline" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>13. Data Protection Officer & Inquiries</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        If you have questions or wish to exercise your data rights, contact our Data Protection Team:
                    </Text>

                    <TouchableOpacity
                        style={styles.contactCard}
                        onPress={handleEmailPress}
                        activeOpacity={0.8}
                    >
                        <View style={[styles.contactIconCircle, styles.tagBlueBg]}>
                            <MaterialIcons name="email" size={24} color="#0284C7" />
                        </View>
                        <View style={styles.contactDetails}>
                            <Text style={styles.contactRole}>Technical Support & Privacy Inquiries</Text>
                            <Text style={styles.contactValue}>info@savoryops.com</Text>
                            <Text style={styles.contactNote}>Account assistance and privacy queries</Text>
                        </View>
                        <MaterialIcons name="open-in-new" size={18} color="#94A3B8" />
                    </TouchableOpacity>

                    <View style={[styles.contactCard, styles.cardTopSpacer]}>
                        <View style={[styles.contactIconCircle, styles.tagGreenBg]}>
                            <MaterialIcons name="location-on" size={24} color="#16A34A" />
                        </View>
                        <View style={styles.contactDetails}>
                            <Text style={styles.contactRole}>Headquarters</Text>
                            <Text style={styles.contactValue}>SavoryOps Technologies</Text>
                            <Text style={styles.contactNote}>Surat, Gujarat, India</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.bottomSpacer} />
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    backButton: { marginRight: 8 },
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    contentContainer: {
        padding: 16,
        paddingBottom: 40,
    },
    headerCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 24,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
        elevation: 3,
        borderTopWidth: 5,
        borderTopColor: '#10B981',
    },
    headerBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        paddingVertical: 5,
        paddingHorizontal: 12,
        borderRadius: 999,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.25)',
        gap: 6,
    },
    headerBadgeText: {
        color: '#047857',
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    headerTitle: {
        fontSize: 28,
        fontWeight: '800',
        color: '#0F172A',
        marginBottom: 10,
        letterSpacing: -0.5,
    },
    highlightText: {
        color: '#10B981',
    },
    headerSubtitle: {
        fontSize: 14,
        lineHeight: 22,
        color: '#64748B',
        marginBottom: 16,
    },
    metaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        paddingTop: 16,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    metaPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    metaLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#334155',
    },
    metaValue: {
        fontSize: 12,
        color: '#64748B',
    },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 20,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 14,
        gap: 10,
    },
    iconBadge: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionTitle: {
        flex: 1,
        fontSize: 17,
        fontWeight: '800',
        color: '#0F172A',
        lineHeight: 23,
    },
    paragraph: {
        fontSize: 14,
        lineHeight: 22,
        color: '#475569',
        marginBottom: 14,
    },
    boldText: {
        fontWeight: '700',
        color: '#1E293B',
    },
    linkText: {
        color: '#10B981',
        fontWeight: '600',
        textDecorationLine: 'underline',
    },
    gridContainer: {
        gap: 12,
        marginTop: 6,
    },
    featureCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    cardHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    cardTag: {
        paddingVertical: 3,
        paddingHorizontal: 8,
        borderRadius: 6,
    },
    cardTagText: {
        fontSize: 10,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    cardTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0F172A',
        flex: 1,
    },
    cardBody: {
        fontSize: 13,
        lineHeight: 20,
        color: '#64748B',
    },
    subsectionCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        borderLeftWidth: 3,
        borderLeftColor: '#10B981',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    subHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        gap: 8,
    },
    subsectionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0F172A',
        flex: 1,
        marginBottom: 6,
    },
    subText: {
        fontSize: 13,
        lineHeight: 20,
        color: '#475569',
        marginBottom: 8,
    },
    bulletItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 8,
        gap: 8,
    },
    bulletDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#10B981',
        marginTop: 7,
    },
    bulletText: {
        flex: 1,
        fontSize: 13,
        lineHeight: 20,
        color: '#475569',
    },
    permissionCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    permissionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 8,
    },
    permissionTitleWrap: {
        flex: 1,
    },
    permissionTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0F172A',
    },
    permissionTarget: {
        fontSize: 11,
        color: '#64748B',
        fontWeight: '500',
    },
    permissionDesc: {
        fontSize: 13,
        lineHeight: 19,
        color: '#475569',
        marginBottom: 6,
    },
    permissionData: {
        fontSize: 12,
        lineHeight: 18,
        color: '#64748B',
    },
    stepBox: {
        flexDirection: 'row',
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
        alignItems: 'flex-start',
    },
    stepNumberBadge: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#10B981',
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepNumberText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
    },
    stepContent: {
        flex: 1,
    },
    stepTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0F172A',
        marginBottom: 4,
    },
    stepDesc: {
        fontSize: 13,
        lineHeight: 19,
        color: '#64748B',
    },
    alertBox: {
        flexDirection: 'row',
        backgroundColor: '#F0F9FF',
        borderRadius: 12,
        padding: 14,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#BAE6FD',
        gap: 10,
        alignItems: 'flex-start',
    },
    alertContent: {
        flex: 1,
    },
    alertTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0369A1',
        marginBottom: 4,
    },
    alertText: {
        fontSize: 12,
        lineHeight: 18,
        color: '#0C4A6E',
    },
    contactCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    contactIconCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    contactDetails: {
        flex: 1,
    },
    contactRole: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '500',
        marginBottom: 2,
    },
    contactValue: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0F172A',
        marginBottom: 2,
    },
    contactNote: {
        fontSize: 11,
        color: '#94A3B8',
    },
    cardTopSpacer: {
        marginTop: 12,
    },
    bottomSpacer: {
        height: 40,
    },
    tagGreenBg: {
        backgroundColor: '#DCFCE7',
    },
    tagGreenText: {
        color: '#15803D',
    },
    tagBlueBg: {
        backgroundColor: '#E0F2FE',
    },
    tagBlueText: {
        color: '#0369A1',
    },
    tagAmberBg: {
        backgroundColor: '#FEF3C7',
    },
    tagAmberText: {
        color: '#B45309',
    },
    tagOrangeBg: {
        backgroundColor: '#FFEDD5',
    },
    tagOrangeText: {
        color: '#C2410C',
    },
    tagPurpleBg: {
        backgroundColor: '#F3E8FF',
    },
    tagPurpleText: {
        color: '#7E22CE',
    },
    tagRedBg: {
        backgroundColor: '#FEE2E2',
    },
    tagRedText: {
        color: '#B91C1C',
    },
});

export default PrivacyPolicyScreen;
