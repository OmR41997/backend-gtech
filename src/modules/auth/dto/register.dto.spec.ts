import { ValidationPipe } from '@nestjs/common';
import { TrimPipe } from '@core/pipes/trim.pipe';
import { RegisterDto } from './register.dto';

describe('RegisterDto validation', () => {
  const trimPipe = new TrimPipe();
  const validationPipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  });

  async function validate(body: Record<string, unknown>) {
    const trimmed = trimPipe.transform(body, { type: 'body' });
    return validationPipe.transform(trimmed, {
      type: 'body',
      metatype: RegisterDto,
    }) as Promise<RegisterDto>;
  }

  it('accepts full user registration payload without any raw IDs and trims fields', async () => {
    const dto = await validate({
      email: '  Vendor@Example.COM  ',
      password: '  Vendor@123  ',
      name: '  Om   Rathore  ',
      role: {
        roleCode: '  VENDOR  ',
        name: '  Vendor   Partner  ',
      },
      party: {
        partyType: '  BUSINESS  ',
        displayName: '  Acme   Corp  ',
        legalName: '  Acme   Corporation Pvt Ltd  ',
        imageUrl: '  https://cdn.example.com/logo.png  ',
      },
      organization: {
        name: '  Acme   Corp  ',
        code: '  acme_corp  ',
        type: '  VENDOR  ',
      },
      addresses: [
        {
          addressType: '  REGISTERED  ',
          addressLine1: '  123   MG Road  ',
          city: '  Bengaluru  ',
          state: '  Karnataka  ',
          country: '  India  ',
          postalCode: '  560001  ',
          isPrimary: true,
        },
      ],
      contacts: [
        {
          contactType: '  EMAIL  ',
          value: '  Support@Acme.COM  ',
          isPrimary: true,
        },
      ],
      bankAccounts: [
        {
          accountHolderName: '  Acme   Corp  ',
          bankName: '  HDFC   Bank  ',
          accountNumber: '  123456789012  ',
          ifscCode: '  hdfc0001234  ',
          branchName: '  MG   Road  ',
          accountType: '  CURRENT  ',
        },
      ],
      documents: [
        {
          documentType: '  PAN_CARD  ',
          documentNumber: '  abcde1234f  ',
          documentUrl: '  https://cdn.example.com/pan.pdf  ',
        },
      ],
    });

    expect(dto.email).toBe('vendor@example.com');
    expect(dto.password).toBe('  Vendor@123  ');
    expect(dto.name).toBe('Om Rathore');
    expect(dto.role).toEqual({
      roleCode: 'vendor',
      name: 'Vendor Partner',
    });
    expect(dto.organization).toEqual({
      name: 'Acme Corp',
      code: 'ACME_CORP',
      type: 'vendor',
    });
    expect(dto.contacts?.[0].value).toBe('support@acme.com');
    expect(dto.bankAccounts?.[0].ifscCode).toBe('HDFC0001234');
    expect(dto.documents?.[0].documentNumber).toBe('ABCDE1234F');
  });

  it('rejects raw ID fields during registration', async () => {
    for (const forbiddenField of [
      'id',
      'userId',
      'partyId',
      'organizationId',
      'roleId',
    ]) {
      await expect(
        validate({
          email: 'user@example.com',
          password: 'Password@123',
          [forbiddenField]: '507f1f77bcf86cd799439011',
        }),
      ).rejects.toThrow();
    }
  });

  it('rejects nested status override on registration organization', async () => {
    await expect(
      validate({
        email: 'user@example.com',
        password: 'Password@123',
        organization: {
          name: 'Acme Corp',
          type: 'vendor',
          status: 'active',
        },
      }),
    ).rejects.toThrow();
  });

  it('rejects client-supplied slug on role and organization', async () => {
    await expect(
      validate({
        email: 'user@example.com',
        password: 'Password@123',
        role: { roleCode: 'vendor', name: 'Vendor', slug: 'vendor' },
      }),
    ).rejects.toThrow();

    await expect(
      validate({
        email: 'user@example.com',
        password: 'Password@123',
        organization: {
          name: 'Acme Corp',
          type: 'vendor',
          slug: 'acme-corp',
        },
      }),
    ).rejects.toThrow();
  });
});
