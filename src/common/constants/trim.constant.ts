export const SKIP_TRIM_FIELDS = new Set([
  // Authentication
  'password',
  'confirmpassword',
  'currentpassword',
  'newpassword',
  'oldpassword',
  'passwordhash',

  // Tokens and credentials
  'token',
  'accesstoken',
  'refreshtoken',
  'authtoken',
  'apikey',
  'secret',
  'clientsecret',
  'privatekey',
  'authorization',
  'credentials',

  // Verification
  'otp',
  'pin',
  'signature',

  // Content that may require exact formatting
  'html',
  'htmlcontent',
  'richtext',
  'markdown',
  'markdowncontent',
  'sourcecode',
  'template',
]);
