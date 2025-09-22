import { useState, useEffect, useRef } from 'react';
import { WebContainer } from '@webcontainer/api';
import type { FileSystemTree } from '@webcontainer/api';

export function useWebContainer() {
  const [container, setContainer] = useState<WebContainer | null>(null);
  const [isBooting, setIsBooting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string>('');
  const bootedRef = useRef(false);

  useEffect(() => {
    const bootContainer = async () => {
      if (bootedRef.current) return;

      try {
        setIsBooting(true);
        setError(null);
        bootedRef.current = true;

        const webcontainerInstance = await WebContainer.boot();
        setContainer(webcontainerInstance);
      } catch (err) {
        console.error('Failed to boot WebContainer:', err);
        setError(err instanceof Error ? err.message : 'Failed to boot WebContainer');
        bootedRef.current = false;
      } finally {
        setIsBooting(false);
      }
    };

    bootContainer();
  }, []);

  const mountFiles = async (files: FileSystemTree) => {
    if (!container) {
      throw new Error('WebContainer not initialized');
    }

    try {
      await container.mount(files);
    } catch (err) {
      console.error('Failed to mount files:', err);
      throw err;
    }
  };

  const installDependencies = async () => {
    if (!container) {
      throw new Error('WebContainer not initialized');
    }

    try {
      const installProcess = await container.spawn('npm', ['install']);
      const exitCode = await installProcess.exit;

      if (exitCode !== 0) {
        throw new Error(`npm install failed with exit code ${exitCode}`);
      }
    } catch (err) {
      console.error('Failed to install dependencies:', err);
      throw err;
    }
  };

  const startDevServer = async () => {
    if (!container) {
      throw new Error('WebContainer not initialized');
    }

    try {
      // Start the dev server
      const serverProcess = await container.spawn('npm', ['run', 'dev']);

      // Wait for server to be ready and get the URL
      container.on('server-ready', (port, url) => {
        setUrl(url);
      });

      return serverProcess;
    } catch (err) {
      console.error('Failed to start dev server:', err);
      throw err;
    }
  };

  const writeFile = async (path: string, content: string) => {
    if (!container) {
      throw new Error('WebContainer not initialized');
    }

    try {
      await container.fs.writeFile(path, content);
    } catch (err) {
      console.error('Failed to write file:', err);
      throw err;
    }
  };

  return {
    container,
    isBooting,
    error,
    url,
    mountFiles,
    installDependencies,
    startDevServer,
    writeFile,
  };
}