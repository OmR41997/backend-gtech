import { Party } from "@module/parties/schemas/party.schema";
import { User } from "@module/users/schemas/user.schema";
import { Types } from "mongoose";

export type UserWithParty = Omit<User, 'partyId'> & {
    _id: Types.ObjectId;
    partyId?: Party | null;
};