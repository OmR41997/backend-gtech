import { HttpStatus } from "@nestjs/common";

export interface ErrorMapping {
    status: HttpStatus;
    message: string;
}

export interface DatabaseError {
    name?: string;
    code?: string;
}