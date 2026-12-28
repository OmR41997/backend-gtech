import {
    registerDecorator,
    ValidationArguments,
    ValidationOptions,
} from "class-validator";

export function IsGreaterThan(
    property: string,
    options?: ValidationOptions,
) {
    return (object: object, propertyName: string) => {
        registerDecorator({
            name: "isGreaterThan",
            target: object.constructor,
            propertyName,
            constraints: [property],
            options,
            validator: {
                validate(value: number, args: ValidationArguments) {
                    const [relatedProperty] = args.constraints;
                    const relatedValue = (args.object as any)[relatedProperty];

                    return typeof value === "number"
                        && typeof relatedValue === "number"
                        && value >= relatedValue;
                },
                defaultMessage(args: ValidationArguments) {
                    return `${args.property} must be greater than or equal to ${args.constraints[0]}`;
                },
            },
        });
    };
}