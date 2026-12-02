import {
  Cloud,
  CloudAlert,
  CloudOff,
  Loader2,
  LogIn,
  LogOut,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { SyncStatus } from '../../core/firebaseSync';

interface AuthSyncBarProps {
  firebaseEnabled: boolean;
  user: User | null;
  authLoading: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function AuthSyncBar({
  firebaseEnabled,
  user,
  authLoading,
  syncStatus,
  syncError,
  onSignIn,
  onSignOut,
}: AuthSyncBarProps) {
  if (!firebaseEnabled) {
    return (
      <div className="auth-sync-bar is-disabled" title="Firebase環境変数が未設定のためローカル保存モードで動作中です">
        <CloudOff size={13} />
        <span>ローカル保存モード（クラウド同期未設定）</span>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="auth-sync-bar is-loading">
        <Loader2 size={14} className="spin-icon" />
        <span>アカウント確認中...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-sync-bar">
        <button
          type="button"
          className="auth-login-btn"
          onClick={onSignIn}
          title="Googleアカウントでログインしてマイピンとレイヤー設定を端末間で同期します"
        >
          <LogIn size={14} />
          <span>Google でログインして端末間同期</span>
        </button>
        {syncError && <div className="auth-error-text">{syncError}</div>}
      </div>
    );
  }

  const displayName = user.displayName || user.email || 'Googleユーザー';

  return (
    <div className="auth-sync-bar is-signed-in">
      <div className="auth-user-row">
        <div className="auth-user-info">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt=""
              className="auth-avatar"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="auth-avatar-fallback">
              {displayName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="auth-user-meta">
            <span className="auth-user-name" title={displayName}>
              {displayName}
            </span>
            <span
              className={`auth-sync-badge is-${syncStatus}`}
              title={syncError ?? undefined}
            >
              {syncStatus === 'syncing' && (
                <>
                  <Loader2 size={10} className="spin-icon" />
                  <span>同期中...</span>
                </>
              )}
              {syncStatus === 'synced' && (
                <>
                  <Cloud size={10} />
                  <span>クラウド同期中</span>
                </>
              )}
              {syncStatus === 'error' && (
                <>
                  <CloudAlert size={10} />
                  <span>同期エラー</span>
                </>
              )}
              {syncStatus === 'idle' && (
                <>
                  <Cloud size={10} />
                  <span>接続済み</span>
                </>
              )}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="icon-btn auth-logout-btn"
          onClick={onSignOut}
          title="ログアウト"
          aria-label="ログアウト"
        >
          <LogOut size={15} />
        </button>
      </div>
      {syncError && <div className="auth-error-text">{syncError}</div>}
    </div>
  );
}
