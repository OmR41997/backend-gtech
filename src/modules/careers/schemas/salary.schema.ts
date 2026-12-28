import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

@Schema({ _id: false })
export class Salary {

    @Prop({ type: Number, required: true, min: 0 })
    min!: number;

    @Prop({ type: Number, required: true, min: 0 })
    max!: number;
}

export const SalarySchema = SchemaFactory.createForClass(Salary);