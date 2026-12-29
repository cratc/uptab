<?php
/** @internal 笔记持久化；写入时核对当前用户和笔记组件归属。 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Notes {

	public static function metadata( $data ) {
        $date = (string) ( $data['due_date'] ?? '' );
        if ( $date ) { $parts = explode( '-', $date ); if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/D', $date ) || ! checkdate( (int) ( $parts[1] ?? 0 ), (int) ( $parts[2] ?? 0 ), (int) $parts[0] ) ) return new WP_Error( 'uptab_todo_date', '截止日期无效', array( 'status' => 400 ) ); }
        return array( 'category' => Uptab_Nav_Store_Context::text( $data['category'] ?? '', 80 ), 'due_date' => $date, 'archived' => empty( $data['archived'] ) ? 0 : 1 );
    }
    /* ---------- 笔记 ---------- */

	/**
	 * 一张磁贴上的全部笔记（笔记与待办都在里面，按排序）。
	 *
	 * 正文不进磁贴的 payload，就存在这张表里；磁贴只是个入口。
	 */
	public static function notes( $user_id, $item_id ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$item_id = (int) $item_id;

		if ( $user_id <= 0 || $item_id <= 0 ) {
			return array();
		}

		// 不是自己的磁贴，就当它没有笔记：不报错，也不返回别人的。
		if ( ! Uptab_Nav_Store_Context::item_belongs( $user_id, $item_id ) ) {
			return array();
		}

		$table = Uptab_Nav_Store_Context::table( 'notes' );
		$rows  = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$table} WHERE user_id = %d AND item_id = %d ORDER BY sort_order ASC, id ASC",
				$user_id,
				$item_id
			),
			ARRAY_A
		);

		$notes = array();
		foreach ( (array) $rows as $row ) {
			$notes[] = Uptab_Nav_Store_Context::cast_note( $row );
		}

		return $notes;
	}

	/**
	 * @return array|WP_Error
	 */
	public static function add_note( $user_id, $data ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $data ) {
			return self::add_note_write( $user_id, $data );
		} );
	}

	private static function add_note_write( $user_id, $data ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$item_id = isset( $data['item_id'] ) ? (int) $data['item_id'] : 0;

		if ( $user_id <= 0 || $item_id <= 0 ) {
			return new WP_Error( 'uptab_bad_note', '没有指定记在哪枚磁贴上', array( 'status' => 400 ) );
		}

		if ( ! Uptab_Nav_Store_Context::item_belongs( $user_id, $item_id ) ) {
			return new WP_Error( 'uptab_item_missing', '这枚磁贴不在了', array( 'status' => 404 ) );
		}
		$owner = Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::load_row( $user_id, $item_id ) );
		$owner_payload = $owner ? json_decode( (string) $owner['payload'], true ) : array();
		if ( ! $owner || 'widget' !== $owner['kind'] || 'note' !== ( $owner_payload['widget_type'] ?? '' ) ) return new WP_Error( 'uptab_bad_note', '笔记必须属于笔记组件', array( 'status' => 400 ) );

		$table  = Uptab_Nav_Store_Context::table( 'notes' );
		$limits = Uptab_Nav_Store_Context::limits();

		$total = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var(
			$wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d", $user_id )
		) );

		if ( $total >= (int) $limits['notes'] ) {
			return new WP_Error( 'uptab_notes_full', '笔记数量已达上限', array( 'status' => 400 ) );
		}

		$type  = Uptab_Nav_Store_Context::pick( isset( $data['type'] ) ? $data['type'] : '', array( 'note', 'todo' ), 'note' );
		$title = Uptab_Nav_Store_Context::text( isset( $data['title'] ) ? $data['title'] : '', 160 );

		if ( '' === $title ) {
			$title = ( 'todo' === $type ) ? '新待办' : '新笔记';
		}

		$max = Uptab_Nav_Store_Context::checked_read( $wpdb->get_var(
			$wpdb->prepare( "SELECT MAX(sort_order) FROM {$table} WHERE user_id = %d AND item_id = %d", $user_id, $item_id )
		) );

		$now = current_time( 'mysql' );

		$metadata = self::metadata( $data ); if ( is_wp_error( $metadata ) ) return $metadata;
        $inserted = $wpdb->insert(
			$table,
			array(
				'user_id'    => $user_id,
				'item_id'    => $item_id,
				'title'      => $title,
				'content'    => Uptab_Nav_Store_Context::long_text( isset( $data['content'] ) ? $data['content'] : '', 20000 ),
				'type'       => $type,
				'category' => $metadata['category'], 'due_date' => $metadata['due_date'], 'archived' => $metadata['archived'],
                'checked'    => 0,
				'sort_order' => ( null === $max ? 0 : ( (int) $max + 1 ) ),
				'created_at' => $now,
				'updated_at' => $now,
			),
			array( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%d', '%s', '%s' )
		);

		if ( ! $inserted ) {
			return new WP_Error( 'uptab_note_failed', '没能保存，请再试一次', array( 'status' => 500 ) );
		}

		$row = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d AND user_id = %d", (int) $wpdb->insert_id, $user_id ),
			ARRAY_A
		) );

		if ( ! $row ) {
			return new WP_Error( 'uptab_note_lost', '保存后读不回来，请刷新页面', array( 'status' => 500 ) );
		}

		return Uptab_Nav_Store_Context::cast_note( $row );
	}

	/**
	 * @return array|WP_Error
	 */
	public static function update_note( $user_id, $note_id, $data ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $note_id, $data ) {
			return self::update_note_write( $user_id, $note_id, $data );
		} );
	}

	private static function update_note_write( $user_id, $note_id, $data ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$note_id = (int) $note_id;

		if ( $user_id <= 0 || $note_id <= 0 ) {
			return new WP_Error( 'uptab_bad_note', '没有指定笔记', array( 'status' => 400 ) );
		}

		$table = Uptab_Nav_Store_Context::table( 'notes' );
		$row   = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d AND user_id = %d", $note_id, $user_id ),
			ARRAY_A
		) );

		if ( ! $row ) {
			return new WP_Error( 'uptab_note_missing', '这条笔记不在了', array( 'status' => 404 ) );
		}

		$metadata = self::metadata( array_merge( $row, $data ) ); if ( is_wp_error( $metadata ) ) return $metadata;
        $fields = $metadata;
		$formats = array( '%s', '%s', '%d' );

		if ( isset( $data['title'] ) ) {
			$fields['title'] = Uptab_Nav_Store_Context::text( $data['title'], 160 );
			$formats[]       = '%s';
		}

		if ( isset( $data['content'] ) ) {
			$fields['content'] = Uptab_Nav_Store_Context::long_text( $data['content'], 20000 );
			$formats[]         = '%s';
		}

		if ( isset( $data['type'] ) ) {
			$fields['type'] = Uptab_Nav_Store_Context::pick( $data['type'], array( 'note', 'todo' ), (string) $row['type'] );
			$formats[]      = '%s';
		}

		if ( isset( $data['checked'] ) ) {
			$fields['checked'] = $data['checked'] ? 1 : 0;
			$formats[]         = '%d';
		}

		if ( $fields ) {
			$fields['updated_at'] = current_time( 'mysql' );
			$formats[]            = '%s';

			if ( false === $wpdb->update( $table, $fields, array( 'id' => $note_id, 'user_id' => $user_id ), $formats, array( '%d', '%d' ) ) ) {
				return new WP_Error( 'uptab_note_failed', '笔记未保存，请重试', array( 'status' => 500, 'outcome' => 'failed' ) );
			}
		}

		$fresh = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d AND user_id = %d", $note_id, $user_id ),
			ARRAY_A
		) );

		if ( ! $fresh ) {
			return new WP_Error( 'uptab_note_missing', '这条笔记不在了', array( 'status' => 404 ) );
		}

		return Uptab_Nav_Store_Context::cast_note( $fresh );
	}

	/**
	 * @return array|WP_Error
	 */
	public static function delete_note( $user_id, $note_id ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $note_id ) {
			return self::delete_note_write( $user_id, $note_id );
		} );
	}

	private static function delete_note_write( $user_id, $note_id ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$note_id = (int) $note_id;

		if ( $user_id <= 0 || $note_id <= 0 ) {
			return new WP_Error( 'uptab_bad_note', '没有指定笔记', array( 'status' => 400 ) );
		}

		$deleted = $wpdb->delete(
			Uptab_Nav_Store_Context::table( 'notes' ),
			array( 'id' => $note_id, 'user_id' => $user_id ),
			array( '%d', '%d' )
		);

		if ( false === $deleted ) {
			return new WP_Error( 'uptab_note_failed', '笔记未删除，请重试', array( 'status' => 500, 'outcome' => 'failed' ) );
		}
		if ( ! $deleted ) {
			return new WP_Error( 'uptab_note_missing', '这条笔记不在了', array( 'status' => 404 ) );
		}

		return array( 'id' => $note_id );
	}
}
