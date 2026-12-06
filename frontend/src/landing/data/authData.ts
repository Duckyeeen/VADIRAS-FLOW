export type AuthMode = 'register' | 'login';
export type AccountType = 'personal' | 'business';

export interface DepartmentOption {
  readonly code: string;
  readonly label: string;
}

export const AUTH_DEPARTMENTS: ReadonlyArray<DepartmentOption> = [
  { code: 'E', label: 'E · Engineering' },
  { code: 'S', label: 'S · Support' },
  { code: 'D', label: 'D · DevOps' },
  { code: 'C', label: 'C · Security' },
  { code: 'P', label: 'P · Product' },
  { code: 'M', label: 'M · Management' },
];

export const AUTH_SHOWCASE = {
  brandName: 'VADIRAS FLOW',
  brandSub: 'ENTERPRISE ARCHITECTURE',
  headlineLine1: 'Bắt đầu hành trình',
  headlineLine2: 'cùng VADIRAS',
  subtitle:
    'Định hình quy trình. Làm chủ vận hành trong một không gian thống nhất và chuẩn xác.',
  backLabel: 'Trang chủ',
} as const;

export const AUTH_COPY = {
  registerTitle: 'Tạo tài khoản',
  loginTitle: 'Đăng nhập',
  subtitle: 'Chọn loại tài khoản để kết nối vào VADIRAS FLOW.',
  switchToLoginButton: 'Đăng nhập',
  switchToRegisterButton: 'Tạo tài khoản',
  accountTypes: {
    personal: {
      title: 'Personal',
      subtitle: 'Cá nhân / Khách hàng',
    },
    business: {
      title: 'Business',
      subtitle: 'Nhân sự doanh nghiệp',
    },
  },
  labels: {
    fullName: 'HỌ VÀ TÊN',
    companyCode: 'MÃ CÔNG TY',
    department: 'PHÒNG BAN',
    employeeId: 'MÃ NHÂN VIÊN',
    email: 'EMAIL',
    password: 'MẬT KHẨU',
  },
  placeholders: {
    fullName: 'Nguyễn Minh Quân',
    companyCode: 'VDR',
    employeeId: '0001',
    email: 'minhanh.nguyen@vadiras.io',
    password: 'Nhập mật khẩu',
  },
  passwordHint: 'Tối thiểu 12 ký tự, bao gồm chữ cái và chữ số.',
  submitLabels: {
    registerPersonal: 'Tạo tài khoản',
    registerBusiness: 'Tạo tài khoản doanh nghiệp',
    loginPersonal: 'Đăng nhập',
    loginBusiness: 'Đăng nhập doanh nghiệp',
  },
  footer: {
    hasAccount: 'Đã có tài khoản?',
    noAccount: 'Chưa có tài khoản?',
    loginAction: 'Đăng nhập',
    registerAction: 'Tạo tài khoản',
    termsPrefix: 'Bằng cách tiếp tục, bạn đồng ý với ',
    termsLink: 'Điều khoản dịch vụ',
    termsJoin: ' và ',
    privacyLink: 'Chính sách bảo mật',
    termsSuffix: ' của VADIRAS FLOW.',
  },
  errors: {
    fullNameRequired: 'Vui lòng nhập họ và tên (tối thiểu 2 ký tự).',
    emailRequired: 'Vui lòng nhập địa chỉ email.',
    emailInvalid: 'Địa chỉ email chưa đúng định dạng.',
    passwordRequired: 'Vui lòng nhập mật khẩu.',
    passwordTooShort: 'Mật khẩu đăng ký cần tối thiểu 12 ký tự.',
    companyRequired: 'Nhập mã công ty.',
    employeeRequired: 'Nhập mã nhân viên.',
  },
} as const;
