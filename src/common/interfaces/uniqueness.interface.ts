export interface ContactUniqueInput {
    contactType: string;
    value: string;
}

export interface AddressUniqueInput {
    latitude?: number;
    longitude?: number;
}

export interface BankAccountUniqueInput {
    accountNumber: string;
}

export interface DocUniqueInput {
    documentType: string;
    documentNumber: string;
}