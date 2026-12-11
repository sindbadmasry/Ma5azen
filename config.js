/**
 * إعدادات التطبيق
 * googleClientId: معرّف عميل الويب (Web client ID) من مشروع Google Cloud
 * يُستخدم لتسجيل دخول صاحب الشركة بحساب جوجل الخاص به وحفظ النسخ الاحتياطية على Drive الخاص به.
 * مثال: '1234567890-abc123.apps.googleusercontent.com'
 */
window.KHORDA_CONFIG = Object.assign({
  // مزامنة النسخ مع Google Drive (مخفية حالياً، والنسخ الاحتياطي على الجهاز فقط)
  enableDriveSync: false,
  googleClientId: '',
  // رابط التطبيق على الويب (اتركه فارغاً ليُستخدم الموقع المفتوح منه التطبيق). مثال: 'https://my-project.web.app/'
  appUrl: '',
  // إعدادات Firebase (firebaseConfig من Firebase Console). لو تركتها null يطلبها التطبيق عند إنشاء أول شركة أونلاين
  firebase: {
    apiKey: 'AIzaSyD-fqCmBAX0Tm3qY_UswNaKOya8YXUvrJY',
    authDomain: 'ma5azen-130f3.firebaseapp.com',
    projectId: 'ma5azen-130f3',
    storageBucket: 'ma5azen-130f3.firebasestorage.app',
    messagingSenderId: '1036851409936',
    appId: '1:1036851409936:web:51bf73b14fdcee38eb8695'
  }
}, window.KHORDA_CONFIG || {});
