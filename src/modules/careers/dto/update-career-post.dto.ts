import { PartialType } from '@nestjs/swagger';
import { CreateCareerPostDto } from './create-post.dto';

export class UpdateCareerPostDto extends PartialType(CreateCareerPostDto) {}
