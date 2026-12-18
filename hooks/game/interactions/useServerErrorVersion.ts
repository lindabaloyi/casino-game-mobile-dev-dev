import { useEffect, useState } from 'react';

export function useServerErrorVersion(serverError: unknown) {
  const [errorVersion, setErrorVersion] = useState(0);

  useEffect(() => {
    if (serverError) {
      setErrorVersion(v => v + 1);
    }
  }, [serverError]);

  return errorVersion;
}