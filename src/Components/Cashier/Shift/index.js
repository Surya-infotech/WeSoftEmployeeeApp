import { useShift } from '../../../context/ShiftContext';
import OpenShiftModal from './OpenShiftModal';
import CashMovementModal from './CashMovementModal';
import DrawerSummaryModal from './DrawerSummaryModal';
import CloseShiftModal from './CloseShiftModal';
import ZReportModal from './ZReportModal';
import ShiftHistoryModal from './ShiftHistoryModal';

const CashierShiftModalHost = () => {
    const { shiftModalMode, openModal, closeModal } = useShift();

    if (!shiftModalMode) return null;

    return (
        <>
            <OpenShiftModal
                visible={shiftModalMode === 'OPEN'}
                onClose={closeModal}
            />

            <CashMovementModal
                visible={shiftModalMode === 'MOVEMENT'}
                onClose={closeModal}
            />

            <DrawerSummaryModal
                visible={shiftModalMode === 'SUMMARY'}
                onClose={closeModal}
                onOpenMovement={() => openModal('MOVEMENT')}
                onOpenCloseShift={() => openModal('CLOSE')}
            />

            <CloseShiftModal
                visible={shiftModalMode === 'CLOSE'}
                onClose={closeModal}
                onBackToSummary={() => openModal('SUMMARY')}
            />

            <ZReportModal
                visible={shiftModalMode === 'Z_REPORT'}
                onClose={closeModal}
            />

            <ShiftHistoryModal
                visible={shiftModalMode === 'HISTORY'}
                onClose={closeModal}
                onViewZReport={(data) => openModal('Z_REPORT', data)}
            />
        </>
    );
};

export default CashierShiftModalHost;
