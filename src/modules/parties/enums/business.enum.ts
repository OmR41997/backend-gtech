
export enum SupplierTypeEnum {
    MANUFACTURER = 'manufacturer',
    DISTRIBUTOR = 'distributor',
    WHOLESALER = 'wholesaler',
    IMPORTER = 'importer',
    SERVICE_PROVIDER = 'service_provider',
    OTHER = 'other',
}

export enum PaymentTermsEnum {
    ADVANCE = 'advance',
    COD = 'cod',
    NET_7 = 'net_7',
    NET_15 = 'net_15',
    NET_30 = 'net_30',
    NET_45 = 'net_45',
    NET_60 = 'net_60',
    CUSTOM = 'custom',
}


export enum BusinessStatusEnum {
    PENDING = 'pending',
    ACTIVE = 'active',
    SUSPENDED = 'suspended',
    REJECTED = 'rejected',
    INACTIVE = 'inactive',
}

export enum OnboardingStatusEnum {
    NOT_STARTED = 'not_started',
    IN_PROGRESS = 'in_progress',
    SUBMITTED = 'submitted',
    APPROVED = 'approved',
    REJECTED = 'rejected',
}

export enum VendorTypeEnum {
    INDIVIDUAL = 'individual',
    BUSINESS = 'business',
    BRAND = 'brand',
}