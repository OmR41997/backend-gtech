import { CreateUserDto } from '@module/users/dto/create-user.dto';

/**
 * Self-registration DTO covering full user profile information without exposing
 * internal IDs. All entity IDs and references (user, role, party, organization,
 * addresses, contacts, bank accounts, documents) are generated and linked
 * behind the scenes.
 */
export class RegisterDto extends CreateUserDto {}
