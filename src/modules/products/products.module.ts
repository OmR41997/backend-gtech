import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { User, UserSchema } from '@module/users/schemas/user.schema';
import { UsersModule } from '@module/users/users.module';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CategoriesService } from './categories.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { Category, CategorySchema } from './schemas/category.schema';
import { Product, ProductSchema } from './schemas/product.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Product.name, schema: ProductSchema },
      { name: Category.name, schema: CategorySchema },
      { name: User.name, schema: UserSchema },
    ]),
    UsersModule,
  ],
  controllers: [ProductsController],
  providers: [ProductsService, CategoriesService, JwtAuthGuard],
  exports: [ProductsService, CategoriesService],
})
export class ProductsModule {}
