import type { FileSystemTree } from '@webcontainer/api';
import { File } from '../types';

export function convertFilesToWebContainerTree(files: File[]): FileSystemTree {
  const tree: FileSystemTree = {};

  const addFileToTree = (file: File, currentTree: FileSystemTree, pathParts: string[]) => {
    if (pathParts.length === 0) return;

    const [currentPart, ...remainingParts] = pathParts;

    if (file.type === 'file' && remainingParts.length === 0) {
      currentTree[currentPart] = {
        file: {
          contents: file.content || '',
        },
      };
    } else if (file.type === 'folder' || remainingParts.length > 0) {
      if (!currentTree[currentPart]) {
        currentTree[currentPart] = {
          directory: {},
        };
      }

      if (file.children && remainingParts.length === 0) {
        // This is the folder itself, process its children
        file.children.forEach(child => {
          const childPathParts = child.path.split('/').filter(part => part !== '');
          addFileToTree(child, currentTree, childPathParts);
        });
      } else if (remainingParts.length > 0) {
        // Continue traversing the path
        addFileToTree(file, currentTree[currentPart].directory!, remainingParts);
      }
    }
  };

  files.forEach(file => {
    const pathParts = file.path.split('/').filter(part => part !== '');
    addFileToTree(file, tree, pathParts);
  });

  return tree;
}

export function createBasicWebProject(): FileSystemTree {
  return {
    'package.json': {
      file: {
        contents: JSON.stringify({
          name: 'ai-generated-website',
          version: '1.0.0',
          description: 'An AI-generated website',
          type: 'module',
          scripts: {
            dev: 'vite',
            build: 'vite build',
            preview: 'vite preview'
          },
          dependencies: {
            'react': '^18.2.0',
            'react-dom': '^18.2.0'
          },
          devDependencies: {
            '@types/react': '^18.2.0',
            '@types/react-dom': '^18.2.0',
            '@vitejs/plugin-react': '^4.0.0',
            'vite': '^4.4.0',
            'typescript': '^5.0.0'
          }
        }, null, 2)
      }
    },
    'vite.config.js': {
      file: {
        contents: `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000
  }
})`
      }
    },
    'index.html': {
      file: {
        contents: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AI Generated Website</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>`
      }
    },
    'src': {
      directory: {
        'main.tsx': {
          file: {
            contents: `import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)`
          }
        },
        'App.tsx': {
          file: {
            contents: `import React from 'react';

function App() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 to-purple-700 text-white">
      <header className="container mx-auto px-6 py-8">
        <h1 className="text-4xl font-bold text-center">Welcome to Your Website</h1>
      </header>
      <main className="container mx-auto px-6 py-16">
        <div className="text-center">
          <p className="text-xl mb-8">This is your AI-generated website!</p>
          <button className="bg-white text-blue-600 px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition-colors">
            Get Started
          </button>
        </div>
      </main>
    </div>
  );
}

export default App;`
          }
        }
      }
    }
  };
}