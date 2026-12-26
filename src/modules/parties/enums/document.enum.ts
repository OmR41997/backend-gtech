
export enum BusinessDocumentTypeEnum {
    PAN_CARD = 'pan_card',
    GST_CERTIFICATE = 'gst_certificate',
    CIN_CERTIFICATE = 'cin_certificate',
    REGISTRATION_CERTIFICATE = 'registration_certificate',
    TRADE_LICENSE = 'trade_license',
    ADDRESS_PROOF = 'address_proof',
    IDENTITY_PROOF = 'identity_proof',
    BANK_PROOF = 'bank_proof',
    CANCELLED_CHEQUE = 'cancelled_cheque',
    AGREEMENT = 'agreement',
    OTHER = 'other',
}

export enum DocumentVerificationStatusEnum {
    PENDING = 'pending',
    VERIFIED = 'verified',
    REJECTED = 'rejected',
    EXPIRED = 'expired',
}
