import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CategoryDto,
  ConversionDto,
  IngredientDto,
  ModifierDto,
  PaymentMethodDto,
  Permission,
  ProductDto,
  UpdateIngredientDto,
  UpdateProductDto,
} from '@noteme/shared';
import { CatalogService } from './catalog.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod.pipe';

@Controller('admin')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  // Categories
  @Get('categories')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  listCategories(@CurrentUser() u: AuthUser) {
    return this.catalog.listCategories(u.restaurantId);
  }

  @Post('categories')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  createCategory(@CurrentUser() u: AuthUser, @Body(new ZodValidationPipe(CategoryDto)) dto: CategoryDto) {
    return this.catalog.createCategory(u.restaurantId, dto);
  }

  @Patch('categories/:id')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  updateCategory(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(CategoryDto)) dto: CategoryDto,
  ) {
    return this.catalog.updateCategory(u.restaurantId, id, dto);
  }

  @Delete('categories/:id')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  deleteCategory(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.catalog.deleteCategory(u.restaurantId, id);
  }

  // Products
  @Get('products')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  listProducts(@CurrentUser() u: AuthUser) {
    return this.catalog.listProducts(u.restaurantId);
  }

  @Post('products')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  createProduct(@CurrentUser() u: AuthUser, @Body(new ZodValidationPipe(ProductDto)) dto: ProductDto) {
    return this.catalog.createProduct(u.restaurantId, dto);
  }

  @Patch('products/:id')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  updateProduct(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateProductDto)) dto: UpdateProductDto,
  ) {
    return this.catalog.updateProduct(u.restaurantId, id, dto);
  }

  @Delete('products/:id')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  archiveProduct(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.catalog.archiveProduct(u.restaurantId, id);
  }

  // Ingredients & conversions
  @Post('ingredients')
  @RequirePermissions(Permission.ADMIN_STOCK)
  createIngredient(@CurrentUser() u: AuthUser, @Body(new ZodValidationPipe(IngredientDto)) dto: IngredientDto) {
    return this.catalog.createIngredient(u.restaurantId, dto);
  }

  @Patch('ingredients/:id')
  @RequirePermissions(Permission.ADMIN_STOCK)
  updateIngredient(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateIngredientDto)) dto: UpdateIngredientDto,
  ) {
    return this.catalog.updateIngredient(u.restaurantId, id, dto);
  }

  @Delete('ingredients/:id')
  @RequirePermissions(Permission.ADMIN_STOCK)
  deleteIngredient(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.catalog.deleteIngredient(u.restaurantId, id);
  }

  @Post('ingredients/:id/conversions')
  @RequirePermissions(Permission.ADMIN_STOCK)
  addConversion(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ConversionDto)) dto: ConversionDto,
  ) {
    return this.catalog.addConversion(u.restaurantId, id, dto);
  }

  @Delete('ingredients/:id/conversions/:convId')
  @RequirePermissions(Permission.ADMIN_STOCK)
  removeConversion(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Param('convId') convId: string,
  ) {
    return this.catalog.removeConversion(u.restaurantId, id, convId);
  }

  // Modifiers
  @Get('modifiers')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  listModifiers(@CurrentUser() u: AuthUser) {
    return this.catalog.listModifiers(u.restaurantId);
  }

  @Post('modifiers')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  createModifier(@CurrentUser() u: AuthUser, @Body(new ZodValidationPipe(ModifierDto)) dto: ModifierDto) {
    return this.catalog.createModifier(u.restaurantId, dto);
  }

  @Patch('modifiers/:id')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  updateModifier(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ModifierDto)) dto: ModifierDto,
  ) {
    return this.catalog.updateModifier(u.restaurantId, id, dto);
  }

  @Delete('modifiers/:id')
  @RequirePermissions(Permission.ADMIN_PRODUCTS)
  deleteModifier(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.catalog.deleteModifier(u.restaurantId, id);
  }

  // Payment methods
  @Get('payment-methods')
  @RequirePermissions(Permission.ADMIN_SETTINGS)
  listPaymentMethods(@CurrentUser() u: AuthUser) {
    return this.catalog.listPaymentMethods(u.restaurantId);
  }

  @Post('payment-methods')
  @RequirePermissions(Permission.ADMIN_SETTINGS)
  createPaymentMethod(@CurrentUser() u: AuthUser, @Body(new ZodValidationPipe(PaymentMethodDto)) dto: PaymentMethodDto) {
    return this.catalog.createPaymentMethod(u.restaurantId, dto);
  }

  @Patch('payment-methods/:id')
  @RequirePermissions(Permission.ADMIN_SETTINGS)
  updatePaymentMethod(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(PaymentMethodDto)) dto: PaymentMethodDto,
  ) {
    return this.catalog.updatePaymentMethod(u.restaurantId, id, dto);
  }

  @Delete('payment-methods/:id')
  @RequirePermissions(Permission.ADMIN_SETTINGS)
  deletePaymentMethod(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.catalog.deletePaymentMethod(u.restaurantId, id);
  }
}
