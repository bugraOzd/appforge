import { providerLabel, useProviders } from './providers';

/** One link for each provider. A normal link, because the API answers with a redirect. */
export function SocialLogin() {
  const providers = useProviders();
  if (providers.length === 0) return null;
  return (
    <>
      <p className="divider">or</p>
      <ul className="plain">
        {providers.map((provider) => (
          <li key={provider}>
            <a className="button secondary" href={`/api/auth/${provider}`}>
              Continue with {providerLabel(provider)}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
