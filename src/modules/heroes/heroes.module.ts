import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { User, UserSchema } from '@module/users/schemas/user.schema';
import { UsersModule } from '@module/users/users.module';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HeroesController } from './heroes.controller';
import { HeroesService } from './heroes.service';
import { Hero, HeroSchema } from './schemas/hero.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Hero.name, schema: HeroSchema },
      { name: User.name, schema: UserSchema },
    ]),
    UsersModule,
  ],
  controllers: [HeroesController],
  providers: [HeroesService, JwtAuthGuard],
  exports: [HeroesService],
})
export class HeroesModule {}
