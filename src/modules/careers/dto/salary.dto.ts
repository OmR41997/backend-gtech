import { IsGreaterThan } from "@common/validators/is-greater-than.validator";
import { ApiProperty } from "@nestjs/swagger";
import { IsNumber, Min } from "class-validator";

export class SalaryDto {

    @ApiProperty({
        description: "Minimum salary amount",
        example: 25000,
        minimum: 0,
    })
    @IsNumber()
    @Min(0)
    min!: number;

    @ApiProperty({
        description: "Maximum salary amount",
        example: 45000,
        minimum: 0,
    })
    @IsNumber()
    @Min(0)
    @IsGreaterThan("min")
    max!: number;
}