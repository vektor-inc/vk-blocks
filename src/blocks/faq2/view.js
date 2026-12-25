const vkFaq2Container = document.getElementsByClassName('vk_faq-accordion');

const FAQ2ToggleLoop = (i) => {
	const titleElement = vkFaq2Container[i].querySelector('.vk_faq_title');
	const contentElement = vkFaq2Container[i].querySelector('.vk_faq_content');

	// Assign unique ID to content element for aria-controls / コンテンツ要素にユニークIDを付与（aria-controls のため）
	const contentId = `vk-faq2-content-${i}`;
	contentElement.setAttribute('id', contentId);

	// Move the question into an inner element that acts as the button, so that dt stays a dt / dt を dt のまま扱わせるため、質問の中身を中の要素へ移してそれをボタンにする
	const buttonElement = titleElement.ownerDocument.createElement('div');
	buttonElement.className = 'vk_faq_title_button';
	while (titleElement.firstChild) {
		buttonElement.appendChild(titleElement.firstChild);
	}
	titleElement.appendChild(buttonElement);

	// Remove the saved aria-label, which hides the question text from screen readers / 保存済みの aria-label は質問文より優先して読み上げられるため取り除く
	titleElement.removeAttribute('aria-label');

	buttonElement.setAttribute('tabindex', '0');
	buttonElement.setAttribute('role', 'button');
	buttonElement.setAttribute('aria-controls', contentId);
	// デフォルト値として false を設定し、open クラスがあれば true に上書きする
	buttonElement.setAttribute('aria-expanded', 'false');

	if (vkFaq2Container[i].classList.contains('vk_faq-accordion-open')) {
		contentElement.classList.add('vk_faq_content-accordion-open');
		buttonElement.setAttribute('aria-expanded', 'true');
	}

	if (vkFaq2Container[i].classList.contains('vk_faq-accordion-close')) {
		contentElement.classList.add('vk_faq_content-accordion-close');
		buttonElement.setAttribute('aria-expanded', 'false');
	}

	const handleToggle = () => {
		if (vkFaq2Container[i].classList.contains('vk_faq-accordion-open')) {
			vkFaq2Container[i].classList.remove('vk_faq-accordion-open');
			vkFaq2Container[i].classList.add('vk_faq-accordion-close');

			contentElement.classList.remove('vk_faq_content-accordion-open');
			contentElement.classList.add('vk_faq_content-accordion-close');
			buttonElement.setAttribute('aria-expanded', 'false');
		} else if (
			vkFaq2Container[i].classList.contains('vk_faq-accordion-close')
		) {
			vkFaq2Container[i].classList.remove('vk_faq-accordion-close');
			vkFaq2Container[i].classList.add('vk_faq-accordion-open');

			contentElement.classList.remove('vk_faq_content-accordion-close');
			contentElement.classList.add('vk_faq_content-accordion-open');
			buttonElement.setAttribute('aria-expanded', 'true');
		}
	};

	// Listen on dt so that its padding and arrow also toggle / 行の余白や矢印を押しても開閉するよう、クリックは dt で受ける
	titleElement.addEventListener(
		'click',
		(e) => {
			// Screen readers announce the state change only on the focused button, so move focus there when the padding or arrow is clicked / 読み上げソフトが開閉を伝えるのはフォーカスのあるボタンだけなので、余白や矢印を押したときはボタンへフォーカスを移す
			if (!buttonElement.contains(e.target)) {
				buttonElement.focus({ preventScroll: true });
			}
			handleToggle();
		},
		false
	);

	// Let a press on the padding or arrow focus the row (not a Tab stop) before the focus moves to the button. Moving from a mouse-focused element keeps the ring hidden until a key is pressed / 余白や矢印を押した時点ではいったん行（Tab では止まらない）がフォーカスを受ける。マウスでフォーカスした要素からボタンへ移すことで、キーを押すまで枠線が出ないようにする
	titleElement.setAttribute('tabindex', '-1');

	// Add keyboard support (Enter / Space) for toggle / Enter / Space キーで開閉できるようにキーボードイベントを追加
	titleElement.addEventListener(
		'keydown',
		(e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				// Prevent default Space key scroll behavior / Space キーはページスクロールを防ぐ
				e.preventDefault();
				handleToggle();
			}
		},
		false
	);
};

for (let i = 0; i < vkFaq2Container.length; i++) {
	FAQ2ToggleLoop(i);
}
